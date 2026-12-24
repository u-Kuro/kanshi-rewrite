import type { boosting_api, boosting_model } from './xgboost_api';
import { MISSING_VALUE, PREDICTION_BATCH_ROWS } from './xgboost_constants';

/** Predicts every row of one matrix; no rows give an empty list and no matrix. The matrix is disposed even when the prediction fails. */
export function predict_matrix(api: boosting_api, booster: boosting_model, feature_values: Float32Array, row_count: number, column_count: number): Float32Array {
  if (row_count === 0) {
    return new Float32Array(0);
  }
  const prediction_matrix = api.create_matrix(feature_values, row_count, column_count, MISSING_VALUE);
  try {
    return booster.predict(prediction_matrix);
  } finally {
    prediction_matrix.dispose();
  }
}

/** Predicts all rows in batches of PREDICTION_BATCH_ROWS, so the library never holds all the rows at once; the predictions keep the row order. */
export function predict_in_batches(api: boosting_api, booster: boosting_model, all_feature_values: Float32Array, total_row_count: number, column_count: number): Float32Array {
  const predictions = new Float32Array(total_row_count);
  for (let first_row = 0; first_row < total_row_count; first_row += PREDICTION_BATCH_ROWS) {
    const batch_row_count = Math.min(PREDICTION_BATCH_ROWS, total_row_count - first_row);
    const batch_values = all_feature_values.subarray(first_row * column_count, (first_row + batch_row_count) * column_count);
    predictions.set(predict_matrix(api, booster, batch_values, batch_row_count, column_count), first_row);
  }
  return predictions;
}
