import { describe, expect, it } from 'vitest';
import { with_trained_booster } from './train_and_check';
import type { trained_model } from './train_and_check';
import { NO_CHILD_INDEX } from './xgboost_constants';
import { create_fake_boosting, event_names_of, FAKE_EVENTS, FAKE_FAILURE } from './xgboost_test_support';
import type { fake_boosting, fake_event_name } from './xgboost_test_support';
import { training_cancelled_error } from './xgboost_training';
import type { training_input, training_hooks, training_params } from './xgboost_training';
import { TEST_MODEL_SCORE_MAX } from './model_score_scale_test_support';

const ROW_COUNT = 3;
const COLUMN_COUNT = 2;
const ROUND_COUNT = 2;
const FILLER_VALUE = 9;
const FIRST_ROW_VALUE = 5;
const SECOND_ROW_VALUE = 6;
const THIRD_ROW_VALUE = 7;
const SPLIT_CHILD_INDEX = 1;
const NO_CALLS = 0;
const ONE_CALL = 1;
const BOTH_DISPOSED = 2;
const USED_RESULT = 'the result of use';

/** The fake booster predicts the first value of every row. */
const TRAINING_INPUT: training_input = {
  feature_values: Float32Array.of(FIRST_ROW_VALUE, FILLER_VALUE, SECOND_ROW_VALUE, FILLER_VALUE, THIRD_ROW_VALUE, FILLER_VALUE),
  labels: Float32Array.from({ length: ROW_COUNT }, (_unused, row) => row),
  row_count: ROW_COUNT,
  column_count: COLUMN_COUNT,
};
const ROUND_PARAMS: training_params = { model_score_max: TEST_MODEL_SCORE_MAX, num_round: ROUND_COUNT, booster_options: {} };
const PREDICTED_VALUES = [FIRST_ROW_VALUE, SECOND_ROW_VALUE, THIRD_ROW_VALUE];

function model_json_with(left_children: readonly number[]): string {
  const tree = { left_children };
  const model = { trees: [tree] };
  return JSON.stringify({ learner: { gradient_booster: { model } } });
}

const SPLIT_MODEL_JSON = model_json_with([SPLIT_CHILD_INDEX, NO_CHILD_INDEX, NO_CHILD_INDEX]);
const NO_SPLIT_MODEL_JSON = model_json_with([NO_CHILD_INDEX]);

function ignore_round(): void {
  // the round reports are not checked in these tests
}

const NEVER_CANCEL: training_hooks = { on_round: ignore_round, is_cancelled: () => false };
const CANCEL_AT_ONCE: training_hooks = { on_round: ignore_round, is_cancelled: () => true };

function count_of(fake: fake_boosting, event: fake_event_name): number {
  return event_names_of(fake.events).filter((recorded) => recorded === event).length;
}

function disposal_count(fake: fake_boosting): number {
  return count_of(fake, FAKE_EVENTS.dispose_booster) + count_of(fake, FAKE_EVENTS.dispose_matrix);
}

function fail_in_use(): never {
  throw FAKE_FAILURE;
}

/** What use was given, and how many disposals had happened by then. */
interface seen_by_use {
  readonly predictions: readonly number[];
  readonly is_created_booster: boolean;
  readonly disposals: number;
}

/** What one run left behind: its result or error, what use saw and what the fake library recorded. */
interface run_outcome {
  readonly result: string | null;
  readonly error: unknown;
  readonly seen: readonly seen_by_use[];
  readonly update_count: number;
  readonly predict_count: number;
  readonly disposal_count: number;
}

function run_case(model_json: string, hooks: training_hooks, fails_in_use: boolean): run_outcome {
  const fake = create_fake_boosting(null, model_json);
  const seen: seen_by_use[] = [];
  const use = (model: trained_model): string => {
    seen.push({ predictions: [...model.training_predictions], is_created_booster: model.booster === fake.models[0], disposals: disposal_count(fake) });
    return USED_RESULT;
  };
  let result: string | null = null;
  let error: unknown = null;
  try {
    result = with_trained_booster(fake.api, TRAINING_INPUT, ROUND_PARAMS, hooks, fails_in_use ? fail_in_use : use);
  } catch (thrown) {
    error = thrown;
  }
  return {
    result,
    error,
    seen,
    update_count: count_of(fake, FAKE_EVENTS.update),
    predict_count: count_of(fake, FAKE_EVENTS.predict),
    disposal_count: disposal_count(fake),
  };
}

function expect_disposed_and_unused(outcome: run_outcome): void {
  expect([outcome.seen.length, outcome.disposal_count]).toEqual([NO_CALLS, BOTH_DISPOSED]);
}

describe('with_trained_booster', () => {
  it('hands the booster and its training predictions to use and disposes both afterwards', () => {
    const outcome = run_case(SPLIT_MODEL_JSON, NEVER_CANCEL, false);
    expect(outcome.result).toBe(USED_RESULT);
    expect(outcome.seen).toEqual([{ predictions: PREDICTED_VALUES, is_created_booster: true, disposals: NO_CALLS }]);
    expect(outcome.update_count).toBe(ROUND_COUNT);
    expect(outcome.predict_count).toBe(ONE_CALL);
    expect(outcome.disposal_count).toBe(BOTH_DISPOSED);
  });

  it('gives null without calling use or predicting when no tree splits, and still disposes', () => {
    const outcome = run_case(NO_SPLIT_MODEL_JSON, NEVER_CANCEL, false);
    expect(outcome.result).toBeNull();
    expect(outcome.predict_count).toBe(NO_CALLS);
    expect_disposed_and_unused(outcome);
  });

  it('disposes both when use throws and passes the error on', () => {
    const outcome = run_case(SPLIT_MODEL_JSON, NEVER_CANCEL, true);
    expect(outcome.disposal_count).toBe(BOTH_DISPOSED);
    expect(outcome.error).toBe(FAKE_FAILURE);
  });

  it('throws the cancel error before any round and disposes once, without calling use', () => {
    const outcome = run_case(SPLIT_MODEL_JSON, CANCEL_AT_ONCE, false);
    expect_disposed_and_unused(outcome);
    expect(outcome.update_count).toBe(NO_CALLS);
    expect(outcome.error).toBeInstanceOf(training_cancelled_error);
  });
});
