import { describe, expect, test } from 'vitest';
import type { row_contents } from './encoder_contents';
import { predict_pool } from './predict_pool';
import type { pool_encoder, pool_prediction, prediction_hooks } from './predict_pool';
import { training_cancelled_error } from './xgboost_training';
import { PREDICTION_BATCH_ROWS } from './xgboost_constants';
import type { fake_boosting, fake_event_name } from './xgboost_test_support';
import { FAKE_EVENTS, create_fake_boosting, create_idle_booster } from './xgboost_test_support';
import { rows_for_media } from './feature_row_test_support';

const FIRST_MEDIA_ID = 5;
const POOL_COLUMN_COUNT = 2;
const UNUSED_CELL = 0;
const SCORE_MAXIMUM = 100;
const POOL_GROUP_NAME = 'pool_group';
const ROWS_SHORT_OF_BATCH = PREDICTION_BATCH_ROWS - 1;
const ROWS_OVER_BATCH = PREDICTION_BATCH_ROWS + 1;
const ROWS_PAST_BATCH = ROWS_OVER_BATCH - PREDICTION_BATCH_ROWS;
const NO_ROWS = 0;
const NO_CONTENT_GROUPS: row_contents['other_contents'] = {};
const NEVER_CANCELLED = Number.POSITIVE_INFINITY;

function contents_of_media(media_id: number, max_score: number): row_contents {
  return {
    favorite_contents: { [POOL_GROUP_NAME]: { [String(media_id)]: max_score } },
    other_contents: NO_CONTENT_GROUPS,
    disliked_contents: NO_CONTENT_GROUPS,
  };
}

/** Writes the id (the fake booster predicts the first cell) and one unused cell. */
const FAKE_POOL_ENCODER: pool_encoder = {
  feature_count: POOL_COLUMN_COUNT,
  encode_row_into(row, encoded_cells) {
    encoded_cells.set([row.media_id, UNUSED_CELL]);
  },
  contents_of_row(row, max_score) {
    return contents_of_media(row.media_id, max_score);
  },
  items_of_row(row) {
    return { media_id: row.media_id, groups: [] };
  },
};

function media_ids_of(row_count: number): number[] {
  return Array.from({ length: row_count }, (_unused, position) => FIRST_MEDIA_ID + position);
}

interface recording_hooks {
  readonly hooks: prediction_hooks;
  readonly batch_reports: (readonly [number, number])[];
}

/** Hooks that record every report and say stop once more than the given number of batches were allowed. */
function hooks_cancelling_after(allowed_batches: number): recording_hooks {
  const batch_reports: (readonly [number, number])[] = [];
  let cancel_questions = 0;
  const hooks: prediction_hooks = {
    is_cancelled: () => {
      cancel_questions += 1;
      return cancel_questions > allowed_batches;
    },
    on_batch: (done_rows, total_rows) => {
      batch_reports.push([done_rows, total_rows]);
    },
  };
  return { hooks, batch_reports };
}

function details_of(fake: fake_boosting, event_name: fake_event_name): number[] {
  return fake.events.filter((recorded) => recorded.event === event_name).map((recorded) => recorded.detail);
}

interface pool_run {
  readonly predict_whole_pool: () => pool_prediction;
  readonly predicted_batch_sizes: () => number[];
  readonly disposed_batch_sizes: () => number[];
  readonly recorded_call_count: () => number;
}

function prepare_pool_run(row_count: number, hooks: prediction_hooks): pool_run {
  const fake = create_fake_boosting();
  const booster = create_idle_booster(fake);
  const pool_rows = rows_for_media(media_ids_of(row_count));
  return {
    predict_whole_pool: () => predict_pool(fake.api, booster, FAKE_POOL_ENCODER, pool_rows, SCORE_MAXIMUM, hooks),
    predicted_batch_sizes: () => details_of(fake, FAKE_EVENTS.predict),
    disposed_batch_sizes: () => details_of(fake, FAKE_EVENTS.dispose_matrix),
    recorded_call_count: () => fake.events.length,
  };
}

const BATCH_CASES = [
  { case_name: 'one row short of a batch', row_count: ROWS_SHORT_OF_BATCH, batch_sizes: [ROWS_SHORT_OF_BATCH] },
  { case_name: 'exactly one batch', row_count: PREDICTION_BATCH_ROWS, batch_sizes: [PREDICTION_BATCH_ROWS] },
  { case_name: 'one row over a batch', row_count: ROWS_OVER_BATCH, batch_sizes: [PREDICTION_BATCH_ROWS, ROWS_PAST_BATCH] },
];

describe('predict_pool', () => {
  test.each(BATCH_CASES)('predicts $case_name in whole batches and keeps the order', ({ row_count, batch_sizes }) => {
    const never_stopping = hooks_cancelling_after(NEVER_CANCELLED);
    const whole_run = prepare_pool_run(row_count, never_stopping.hooks);
    const prediction = whole_run.predict_whole_pool();
    expect(whole_run.predicted_batch_sizes()).toEqual(batch_sizes);
    expect(whole_run.disposed_batch_sizes()).toEqual(batch_sizes);
    expect([...prediction.scores]).toEqual(media_ids_of(row_count));
    expect(prediction.contents).toEqual(media_ids_of(row_count).map((media_id) => contents_of_media(media_id, SCORE_MAXIMUM)));
  });

  test('reports the rows done after every batch', () => {
    const reporting = hooks_cancelling_after(NEVER_CANCELLED);
    prepare_pool_run(ROWS_OVER_BATCH, reporting.hooks).predict_whole_pool();
    expect(reporting.batch_reports).toEqual([
      [PREDICTION_BATCH_ROWS, ROWS_OVER_BATCH],
      [ROWS_OVER_BATCH, ROWS_OVER_BATCH],
    ]);
  });

  test.each([
    { allowed_batches: NO_ROWS, predicted_batch_sizes: [] },
    { allowed_batches: ROWS_PAST_BATCH, predicted_batch_sizes: [PREDICTION_BATCH_ROWS] },
  ])('stops between batches after $allowed_batches allowed and predicts nothing after it', ({ allowed_batches, predicted_batch_sizes }) => {
    const stopping = hooks_cancelling_after(allowed_batches);
    const stopped_run = prepare_pool_run(ROWS_OVER_BATCH, stopping.hooks);
    expect(stopped_run.predict_whole_pool).toThrow(training_cancelled_error);
    expect(stopped_run.predicted_batch_sizes()).toEqual(predicted_batch_sizes);
    expect(stopping.batch_reports).toHaveLength(predicted_batch_sizes.length);
  });

  test('gives nothing and calls nothing for an empty pool', () => {
    const silent = hooks_cancelling_after(NEVER_CANCELLED);
    const empty_run = prepare_pool_run(NO_ROWS, silent.hooks);
    const prediction = empty_run.predict_whole_pool();
    expect(prediction.scores).toHaveLength(NO_ROWS);
    expect(prediction.contents).toHaveLength(NO_ROWS);
    expect(empty_run.recorded_call_count()).toBe(NO_ROWS);
    expect(silent.batch_reports).toHaveLength(NO_ROWS);
  });
});
