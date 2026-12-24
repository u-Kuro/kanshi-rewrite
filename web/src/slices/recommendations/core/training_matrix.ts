import type { feature_encoder } from './feature_encoder';
import { number_at } from './number_access';
import { MISSING_TRAINING_ROW_MESSAGE } from './training_matrix_constants';
import type { feature_row } from './feature_row';
import type { training_input } from './xgboost_training';

/** The part of the fitted encoder that the matrix builders use. */
export type row_encoder = Pick<feature_encoder, 'feature_count' | 'encode_row_into'>;

/** The values of the rows, row by row, rounded to the 32 bit floats the boosting library takes; a cell without a value stays NaN. */
export function encode_rows(encoder: row_encoder, rows: readonly feature_row[]): Float32Array {
  const column_count = encoder.feature_count;
  const feature_values = new Float32Array(rows.length * column_count);
  const encoded_row = new Float64Array(column_count);
  rows.forEach((row, row_index) => {
    encoder.encode_row_into(row, encoded_row);
    feature_values.set(encoded_row, row_index * column_count);
  });
  return feature_values;
}

function listed_row_at(user_rows: readonly feature_row[], position: number): feature_row {
  const listed_row = user_rows[position];
  if (listed_row === undefined) {
    throw new Error(MISSING_TRAINING_ROW_MESSAGE);
  }
  return listed_row;
}

/** The matrix and the labels of the listed titles at the training positions, in that order (old code: trainX and trainY); the labels are the raw scores. */
export function build_training_input(
  encoder: row_encoder,
  user_rows: readonly feature_row[],
  user_scores: readonly number[],
  train_positions: readonly number[],
): training_input {
  const training_rows = train_positions.map((position) => listed_row_at(user_rows, position));
  return {
    feature_values: encode_rows(encoder, training_rows),
    labels: Float32Array.from(train_positions, (position) => number_at(user_scores, position)),
    row_count: training_rows.length,
    column_count: encoder.feature_count,
  };
}
