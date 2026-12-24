import { describe, expect, it } from 'vitest';
import { train_booster, training_cancelled_error, type training_hooks, type training_input, type training_params } from './xgboost_training';
import { BOOSTER_DEVICE_NAME, BOOSTER_THREAD_COUNT, BOOSTER_VERBOSITY, DEFAULT_BASE_SCORE, INVALID_ROUND_COUNT_MESSAGE } from './xgboost_constants';
import { create_boosting_failing_at, create_fake_boosting, expect_recorded_events, FAKE_EVENTS, FAKE_FAILURE, type fake_boosting, type fake_event_name } from './xgboost_test_support';
import { TEST_MODEL_SCORE_MAX } from './model_score_scale_test_support';

const TRAINING_ROWS = 4;
const FEATURE_COLUMNS = 2;
const LABEL_STEP = 2;
const MEAN_OF_STEPPED_LABELS = 3;
const ROUNDS = 3;
const NEVER_CANCEL = Number.POSITIVE_INFINITY;
const CANCEL_ON_THIRD_CHECK = 3;
const CANCEL_ON_FIRST_CHECK = 1;
const FAILING_ROUND = 1;
const DEPTH_OPTION = 3;
const ASKED_THREADS = 8;
const ASKED_VERBOSITY = 2;
const ASKED_DEVICE = 'gpu';
const NEGATIVE_ROUNDS = -1;
const FRACTIONAL_ROUNDS = 2.5;
const INVALID_ROUND_COUNTS = [0, NEGATIVE_ROUNDS, FRACTIONAL_ROUNDS, Number.NaN, Number.POSITIVE_INFINITY];
const ROUND_INDEXES = Array.from({ length: ROUNDS }, (_unused, round_index) => round_index);
const SETUP_EVENTS = [FAKE_EVENTS.create_matrix, FAKE_EVENTS.set_labels, FAKE_EVENTS.create_booster];

const STEPPED_INPUT: training_input = {
  feature_values: Float32Array.from({ length: TRAINING_ROWS * FEATURE_COLUMNS }, (_unused, position) => position),
  labels: Float32Array.from({ length: TRAINING_ROWS }, (_unused, row) => row * LABEL_STEP),
  row_count: TRAINING_ROWS,
  column_count: FEATURE_COLUMNS,
};
const NO_ROWS_INPUT: training_input = { feature_values: new Float32Array(0), labels: new Float32Array(0), row_count: 0, column_count: FEATURE_COLUMNS };
const ROUND_PARAMS: training_params = { model_score_max: TEST_MODEL_SCORE_MAX, num_round: ROUNDS, booster_options: { max_depth: DEPTH_OPTION } };

interface round_probe {
  readonly hooks: training_hooks;
  readonly reports: (readonly [number, number])[];
}

/** Hooks that record every report and ask to stop at the given check (counting from 1). */
function create_round_probe(cancel_on_check: number): round_probe {
  const reports: [number, number][] = [];
  let check_count = 0;
  return {
    reports,
    hooks: {
      on_round: (done_rounds, total_rounds) => {
        reports.push([done_rounds, total_rounds]);
      },
      is_cancelled: () => {
        check_count += 1;
        return check_count >= cancel_on_check;
      },
    },
  };
}

/** The events of a run that did the given number of updates and then disposed the booster and the matrix. */
function disposed_run_events(update_count: number): readonly fake_event_name[] {
  const update_events = Array.from({ length: update_count }, () => FAKE_EVENTS.update);
  return [...SETUP_EVENTS, ...update_events, FAKE_EVENTS.dispose_booster, FAKE_EVENTS.dispose_matrix];
}

/** Hooks that never cancel; the reports they record are not read. */
const UNOBSERVED_HOOKS: training_hooks = create_round_probe(NEVER_CANCEL).hooks;

/** Trains the stepped input through the given fake. */
function train_stepped(fake: fake_boosting, hooks: training_hooks, params: training_params = ROUND_PARAMS): ReturnType<typeof train_booster> {
  return train_booster(fake.api, STEPPED_INPUT, params, hooks);
}

describe('train_booster', () => {
  it('gives the booster the label mean and the fixed settings, which win over the options of the caller', () => {
    const options_fake = create_fake_boosting();
    const asked_options = { max_depth: DEPTH_OPTION, device: ASKED_DEVICE, nthread: ASKED_THREADS, verbosity: ASKED_VERBOSITY };
    train_stepped(options_fake, UNOBSERVED_HOOKS, { model_score_max: TEST_MODEL_SCORE_MAX, num_round: ROUNDS, booster_options: asked_options });
    expect(options_fake.booster_params).toEqual([
      { max_depth: DEPTH_OPTION, base_score: MEAN_OF_STEPPED_LABELS, device: BOOSTER_DEVICE_NAME, nthread: BOOSTER_THREAD_COUNT, verbosity: BOOSTER_VERBOSITY },
    ]);
  });

  it('starts from the default base score when there are no labels', () => {
    const unlabelled_fake = create_fake_boosting();
    train_booster(unlabelled_fake.api, NO_ROWS_INPUT, ROUND_PARAMS, UNOBSERVED_HOOKS);
    expect(unlabelled_fake.booster_params).toEqual([expect.objectContaining({ base_score: DEFAULT_BASE_SCORE })]);
  });

  it('creates the matrix, sets the labels and runs the rounds in order, reporting each one', () => {
    const ordered_fake = create_fake_boosting();
    const probe = create_round_probe(NEVER_CANCEL);
    const trained = train_stepped(ordered_fake, probe.hooks);
    expect_recorded_events(ordered_fake, [...SETUP_EVENTS, ...ROUND_INDEXES.map(() => FAKE_EVENTS.update)]);
    expect(ordered_fake.events.filter((recorded) => recorded.event === FAKE_EVENTS.update).map((recorded) => recorded.detail)).toEqual(ROUND_INDEXES);
    expect(ordered_fake.events[0]).toEqual({ event: FAKE_EVENTS.create_matrix, detail: TRAINING_ROWS });
    expect(probe.reports).toEqual(ROUND_INDEXES.map((round_index) => [round_index + 1, ROUNDS]));
    expect(ordered_fake.matrices[0]?.missing_value).toBeNaN();
    expect(trained.training_matrix).toBe(ordered_fake.matrices[0]);
    expect(trained.booster).toBe(ordered_fake.models[0]);
  });

  it.each(INVALID_ROUND_COUNTS)('refuses %s rounds before creating anything', (round_count) => {
    const refusing_fake = create_fake_boosting();
    const refused_params: training_params = { model_score_max: TEST_MODEL_SCORE_MAX, num_round: round_count, booster_options: {} };
    expect(() => train_stepped(refusing_fake, UNOBSERVED_HOOKS, refused_params)).toThrow(INVALID_ROUND_COUNT_MESSAGE);
    expect(refusing_fake.events).toEqual([]);
  });

  it('disposes the booster and then the matrix and rethrows when a round fails', () => {
    const failing_round_fake = create_boosting_failing_at(FAKE_EVENTS.update, FAILING_ROUND);
    const probe = create_round_probe(NEVER_CANCEL);
    expect(() => train_stepped(failing_round_fake, probe.hooks)).toThrow(FAKE_FAILURE);
    expect_recorded_events(failing_round_fake, disposed_run_events(FAILING_ROUND + 1));
    expect(probe.reports).toHaveLength(FAILING_ROUND);
  });

  it('disposes only the matrix when the booster cannot be created', () => {
    const unbuildable_fake = create_boosting_failing_at(FAKE_EVENTS.create_booster, 0);
    expect(() => train_stepped(unbuildable_fake, UNOBSERVED_HOOKS)).toThrow(FAKE_FAILURE);
    expect_recorded_events(unbuildable_fake, [...SETUP_EVENTS, FAKE_EVENTS.dispose_matrix]);
  });

  it('stops before the next round when cancelled and disposes the booster and the matrix', () => {
    const cancelled_fake = create_fake_boosting();
    const cancelling_probe = create_round_probe(CANCEL_ON_THIRD_CHECK);
    expect(() => train_stepped(cancelled_fake, cancelling_probe.hooks)).toThrow(training_cancelled_error);
    expect_recorded_events(cancelled_fake, disposed_run_events(CANCEL_ON_THIRD_CHECK - 1));
    expect(cancelling_probe.reports).toHaveLength(CANCEL_ON_THIRD_CHECK - 1);
  });

  it('runs no round when it is cancelled before the first one', () => {
    const early_fake = create_fake_boosting();
    expect(() => train_stepped(early_fake, create_round_probe(CANCEL_ON_FIRST_CHECK).hooks)).toThrow(training_cancelled_error);
    expect_recorded_events(early_fake, disposed_run_events(0));
  });
});
