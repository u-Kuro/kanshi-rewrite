import { describe, expect, it } from 'vitest';
import { PREDICTION_BATCH_ROWS } from './xgboost_constants';
import { predict_in_batches, predict_matrix } from './xgboost_prediction';
import { create_boosting_failing_at, create_fake_boosting, create_idle_booster, expect_recorded_events, FAKE_EVENTS, FAKE_FAILURE, type fake_boosting } from './xgboost_test_support';

const PREDICTED_COLUMNS = 3;
const FEW_ROWS = 5;
const NO_ROWS = 0;
const FULL_BATCHES = 2;
const TAIL_ROWS = 76;
const MANY_ROWS = FULL_BATCHES * PREDICTION_BATCH_ROWS + TAIL_ROWS;
const MATRIX_PREDICTION_EVENTS = [FAKE_EVENTS.create_matrix, FAKE_EVENTS.predict, FAKE_EVENTS.dispose_matrix];

type prediction_function = typeof predict_matrix;

/** Every cell is 0 except the first column, which holds the row number, so the fake booster predicts the row number. */
function row_numbered_values(row_count: number): Float32Array {
  return Float32Array.from({ length: row_count * PREDICTED_COLUMNS }, (_unused, position) => (position % PREDICTED_COLUMNS === 0 ? position / PREDICTED_COLUMNS : 0));
}

function row_numbers(row_count: number): Float32Array {
  return new Float32Array(row_count).map((_unused, row_number) => row_number);
}

/** Predicts rows numbered from 0 with the given prediction function, through an idle booster made from the given fake. */
function predict_numbered_rows(fake: fake_boosting, predict: prediction_function, row_count: number): Float32Array {
  return predict(fake.api, create_idle_booster(fake), row_numbered_values(row_count), row_count, PREDICTED_COLUMNS);
}

describe('predict_matrix', () => {
  it('gives an empty list and creates no matrix when there are no rows', () => {
    const idle_fake = create_fake_boosting();
    expect(predict_numbered_rows(idle_fake, predict_matrix, NO_ROWS)).toHaveLength(NO_ROWS);
    expect_recorded_events(idle_fake, []);
  });

  it('predicts through one matrix with the missing marker and disposes it', () => {
    const matrix_fake = create_fake_boosting();
    expect(predict_numbered_rows(matrix_fake, predict_matrix, FEW_ROWS)).toEqual(row_numbers(FEW_ROWS));
    expect_recorded_events(matrix_fake, MATRIX_PREDICTION_EVENTS);
    expect(matrix_fake.matrices[0]?.missing_value).toBeNaN();
  });

  it('disposes the matrix when the prediction fails', () => {
    const failing_fake = create_boosting_failing_at(FAKE_EVENTS.predict, FEW_ROWS);
    expect(() => predict_numbered_rows(failing_fake, predict_matrix, FEW_ROWS)).toThrow(FAKE_FAILURE);
    expect_recorded_events(failing_fake, MATRIX_PREDICTION_EVENTS);
  });
});

describe('predict_in_batches', () => {
  it('predicts full batches and a short last batch and keeps the row order', () => {
    const batches_fake = create_fake_boosting();
    expect(predict_numbered_rows(batches_fake, predict_in_batches, MANY_ROWS)).toEqual(row_numbers(MANY_ROWS));
    expect(batches_fake.matrices.map((matrix) => matrix.row_count)).toEqual([PREDICTION_BATCH_ROWS, PREDICTION_BATCH_ROWS, TAIL_ROWS]);
  });

  it('uses one matrix for exactly one batch of rows', () => {
    const one_batch_fake = create_fake_boosting();
    predict_numbered_rows(one_batch_fake, predict_in_batches, PREDICTION_BATCH_ROWS);
    expect(one_batch_fake.matrices).toHaveLength(1);
  });

  it('uses no matrix for no rows', () => {
    const no_batch_fake = create_fake_boosting();
    expect(predict_numbered_rows(no_batch_fake, predict_in_batches, NO_ROWS)).toEqual(row_numbers(NO_ROWS));
    expect(no_batch_fake.matrices).toHaveLength(0);
  });
});
