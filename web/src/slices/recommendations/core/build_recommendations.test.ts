import { describe, expect, test } from 'vitest';
import { training_cancelled_error } from './xgboost_training';
import type { fake_event_name, fake_boosting } from './xgboost_test_support';
import { FAKE_EVENTS, create_fake_boosting, event_names_of } from './xgboost_test_support';
import { NO_CHILD_INDEX } from './xgboost_constants';
import { recommendation_entry_records_schema } from './recommendation_record';
import * as valibot from 'valibot';
import { GENRE_ACTION, GENRE_DRAMA, STUDIO_FIRST_MAIN, TAG_MECHA_ENTRY, media_with, items_by_position, positions_below, NOTHING_FILTERED } from './feature_row_test_support';
import type { feature_media } from './feature_media';
import { BUILD_STAGE_PREDICT_BATCHES, BUILD_STAGE_TRAIN_ROUNDS } from './build_recommendations_constants';
import type { build_hooks, build_stage, recommendation_build, recommendation_build_input } from './build_recommendations';
import { build_recommendations } from './build_recommendations';
import { TEST_MODEL_SCORE_MAX } from './model_score_scale_test_support';
import { number_at } from './number_access';

const POOL_SIZE = 50;
const LISTED_COUNT = 12;
const TRAIN_COUNT = 10;
const ROUND_COUNT = 3;
const FIRST_POOL_MEDIA_ID = 7000;
const POPULARITY_START = 300;
const POPULARITY_STEP = 41;
const WEIGHTED_SCORE_START = 50;
const WEIGHTED_SCORE_SPREAD = 35;
const TAGGED_EVERY = 4;
const ACTION_ONLY_EVERY = 3;
const FIRST_LISTED_SCORE = 45;
const LISTED_SCORE_STEP = 5;
const ONE_ROUND_ALLOWED = 1;
const NO_CALLS = 0;
const SMALLEST_ERROR_PERCENT = 0;
const NO_STOP_LIMIT = Number.POSITIVE_INFINITY;
const NO_BUILD_MESSAGE = 'The run gave no result.';
const FIRST_SPLIT_CHILD = 1;
/** The listed scores reach this, so the user scores on a 100 point scale. */
const USER_SCALE_MAX = 100;
/** A model scale wider than the user scale: the way back then shrinks the predictions, which stay inside the user scale. */
const WIDER_MODEL_SCORE_MAX = 1000;
const SMALLEST_VISIBLE_SCORE = 1;

function model_json_with_children(child_indices: readonly number[]): string {
  const gradient_booster = { model: { trees: [{ left_children: child_indices }] } };
  return JSON.stringify({ learner: { gradient_booster } });
}

const LEAF_ONLY_CHILDREN = [NO_CHILD_INDEX];
const MODEL_JSON_WITHOUT_SPLIT = model_json_with_children(LEAF_ONLY_CHILDREN);
const MODEL_JSON_WITH_SPLIT = model_json_with_children([FIRST_SPLIT_CHILD, ...LEAF_ONLY_CHILDREN, ...LEAF_ONLY_CHILDREN]);

function pool_media_at(position: number): feature_media {
  return media_with({
    media_id: FIRST_POOL_MEDIA_ID + position,
    popularity: POPULARITY_START + position * POPULARITY_STEP,
    weighted_score: WEIGHTED_SCORE_START + (position % WEIGHTED_SCORE_SPREAD),
    studios: [STUDIO_FIRST_MAIN],
    tags: position % TAGGED_EVERY === 0 ? [TAG_MECHA_ENTRY] : [],
    genres: position % ACTION_ONLY_EVERY === 0 ? [GENRE_ACTION] : [GENRE_ACTION, GENRE_DRAMA],
  });
}

const POOL = items_by_position(POOL_SIZE, pool_media_at);

function build_input_with(num_round: number): recommendation_build_input {
  return {
    pool: POOL,
    user_media: POOL.slice(0, LISTED_COUNT),
    user_scores: Array.from({ length: LISTED_COUNT }, (_unused, position) => FIRST_LISTED_SCORE + position * LISTED_SCORE_STEP),
    train_positions: positions_below(TRAIN_COUNT),
    params: { model_score_max: TEST_MODEL_SCORE_MAX, num_round, booster_options: {} },
    ...NOTHING_FILTERED,
  };
}

interface recording_build_hooks {
  readonly hooks: build_hooks;
  readonly progress_reports: (readonly [build_stage, number])[];
}

/** Hooks that record every report and say stop once more than the given number of questions were allowed to pass. */
function build_hooks_stopping_after(allowed_questions: number): recording_build_hooks {
  const progress_reports: (readonly [build_stage, number])[] = [];
  let stop_questions = 0;
  const hooks: build_hooks = {
    is_cancelled: () => {
      stop_questions += 1;
      return stop_questions > allowed_questions;
    },
    on_progress: (stage, fraction) => {
      progress_reports.push([stage, fraction]);
    },
  };
  return { hooks, progress_reports };
}

function fake_with_model(model_json: string): fake_boosting {
  return create_fake_boosting(null, model_json);
}

function build_with(fake: fake_boosting, hooks: build_hooks): recommendation_build | null {
  return build_recommendations(fake.api, build_input_with(ROUND_COUNT), hooks);
}

function built_or_fail(build: recommendation_build | null): recommendation_build {
  if (build === null) {
    throw new Error(NO_BUILD_MESSAGE);
  }
  return build;
}

function unstopped_build_of(fake: fake_boosting): recommendation_build {
  return built_or_fail(build_with(fake, build_hooks_stopping_after(NO_STOP_LIMIT).hooks));
}

function names_recorded_as(fake: fake_boosting, wanted: fake_event_name): fake_event_name[] {
  return event_names_of(fake.events).filter((name) => name === wanted);
}

function expect_pool_never_predicted(fake: fake_boosting): void {
  expect(names_recorded_as(fake, FAKE_EVENTS.predict)).toHaveLength(NO_CALLS);
}

function expect_rounds_trained(fake: fake_boosting, round_count: number): void {
  expect(names_recorded_as(fake, FAKE_EVENTS.update)).toHaveLength(round_count);
}

function fractions_of(progress_reports: readonly (readonly [build_stage, number])[], stage: build_stage): number[] {
  return progress_reports.filter(([reported_stage]) => reported_stage === stage).map(([, fraction]) => fraction);
}

describe('build_recommendations', () => {
  test('ranks every pool title once, in pool order, with records that pass the schema', () => {
    const build = unstopped_build_of(fake_with_model(MODEL_JSON_WITH_SPLIT));
    expect(build.records.map((record) => record.media_id)).toEqual(POOL.map((media) => media.media_id));
    expect(valibot.safeParse(recommendation_entry_records_schema, build.records).success).toBe(true);
    expect(build.pool_contents).toHaveLength(POOL_SIZE);
  });

  test('gives the modes of the pool and a finite error percent in the summary', () => {
    const { summary } = unstopped_build_of(fake_with_model(MODEL_JSON_WITH_SPLIT));
    const modes = [summary.weighted_score_mode, summary.anime_popularity_mode, summary.manga_popularity_mode, summary.novel_popularity_mode];
    expect(modes.every((mode) => mode !== null && Number.isFinite(mode))).toBe(true);
    expect(summary.recommendation_error).toBeGreaterThanOrEqual(SMALLEST_ERROR_PERCENT);
  });

  test('reports every training round and every prediction batch up to one', () => {
    const reporting = build_hooks_stopping_after(NO_STOP_LIMIT);
    built_or_fail(build_with(fake_with_model(MODEL_JSON_WITH_SPLIT), reporting.hooks));
    const round_fractions = Array.from({ length: ROUND_COUNT }, (_unused, round) => (round + 1) / ROUND_COUNT);
    expect(fractions_of(reporting.progress_reports, BUILD_STAGE_TRAIN_ROUNDS)).toEqual(round_fractions);
    expect(fractions_of(reporting.progress_reports, BUILD_STAGE_PREDICT_BATCHES)).toEqual([1]);
  });

  test('stops within one round when asked and predicts nothing', () => {
    const fake = fake_with_model(MODEL_JSON_WITH_SPLIT);
    const stopping = build_hooks_stopping_after(ONE_ROUND_ALLOWED);
    expect(() => build_with(fake, stopping.hooks)).toThrow(training_cancelled_error);
    expect_rounds_trained(fake, ONE_ROUND_ALLOWED);
    expect_pool_never_predicted(fake);
  });

  test('gives null without predicting the pool when the model has no split', () => {
    const fake = fake_with_model(MODEL_JSON_WITHOUT_SPLIT);
    expect(build_with(fake, build_hooks_stopping_after(NO_STOP_LIMIT).hooks)).toBeNull();
    expect_pool_never_predicted(fake);
    expect_rounds_trained(fake, ROUND_COUNT);
  });
});

/** The predicted score of every pool title when the booster learns on a scale that ends at model_score_max. */
function predicted_scores_on(model_score_max: number): number[] {
  const input = build_input_with(ROUND_COUNT);
  const scaled_input = { ...input, params: { ...input.params, model_score_max } };
  const build = build_recommendations(fake_with_model(MODEL_JSON_WITH_SPLIT).api, scaled_input, build_hooks_stopping_after(NO_STOP_LIMIT).hooks);
  return built_or_fail(build).records.map((record) => record.predicted_score);
}

describe('build_recommendations score scales', () => {
  test('trains on the listed scores brought to the model scale', () => {
    const fake = fake_with_model(MODEL_JSON_WITH_SPLIT);
    unstopped_build_of(fake);
    const { train_positions, user_scores } = build_input_with(ROUND_COUNT);
    const expected_labels = train_positions.map((position) => Math.fround(number_at(user_scores, position) * (TEST_MODEL_SCORE_MAX / USER_SCALE_MAX)));
    const training_labels = fake.matrices.slice(0, 1).flatMap((matrix) => Array.from(matrix.labels));
    expect(training_labels).toEqual(expected_labels);
  });

  test('gives the predictions back on the user scale', () => {
    // The fake booster predicts the same number whatever it learned, so only the way back differs between the two runs.
    const same_scale = predicted_scores_on(USER_SCALE_MAX);
    const wider_scale = predicted_scores_on(WIDER_MODEL_SCORE_MAX);
    expect(same_scale.some((score) => score > SMALLEST_VISIBLE_SCORE)).toBe(true);
    wider_scale.forEach((score, position) => {
      expect(score).toBeCloseTo(number_at(same_scale, position) * (USER_SCALE_MAX / WIDER_MODEL_SCORE_MAX));
    });
  });
});
