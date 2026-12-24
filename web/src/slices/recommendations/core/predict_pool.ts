import { encode_rows } from './training_matrix';
import type { row_encoder } from './training_matrix';
import type { row_contents } from './encoder_contents';
import type { title_items_record } from './title_items_record';
import type { feature_encoder } from './feature_encoder';
import type { feature_row } from './feature_row';
import { PREDICTION_BATCH_ROWS } from './xgboost_constants';
import { predict_matrix } from './xgboost_prediction';
import { throw_if_cancelled } from './xgboost_training';
import type { boosting_api, boosting_model } from './xgboost_api';

/** The part of the fitted encoder that the pool prediction uses. */
export type pool_encoder = row_encoder & Pick<feature_encoder, 'contents_of_row' | 'items_of_row'>;

/** Called after every batch, and asked before every batch whether to stop. */
export interface prediction_hooks {
  readonly is_cancelled: () => boolean;
  readonly on_batch: (done_rows: number, total_rows: number) => void;
}

/** The predicted score of every pool title and its contents, both in the order of the pool. */
export interface pool_prediction {
  readonly scores: Float64Array;
  readonly contents: readonly row_contents[];
  readonly title_items: readonly title_items_record[];
}

/**
 * Predicts the whole pool in batches of PREDICTION_BATCH_ROWS (old code: the prediction loop of buildRecommendations).
 * Asks is_cancelled before every batch and throws training_cancelled_error (throw_if_cancelled) when it says stop; the rows of a batch are encoded only when the batch runs.
 */
export function predict_pool(
  api: boosting_api,
  booster: boosting_model,
  encoder: pool_encoder,
  pool_rows: readonly feature_row[],
  max_score: number,
  hooks: prediction_hooks,
): pool_prediction {
  const total_rows = pool_rows.length;
  const scores = new Float64Array(total_rows);
  const contents: row_contents[] = [];
  const title_items: title_items_record[] = [];
  for (let first_row = 0; first_row < total_rows; first_row += PREDICTION_BATCH_ROWS) {
    throw_if_cancelled(hooks.is_cancelled);
    const batch_rows = pool_rows.slice(first_row, first_row + PREDICTION_BATCH_ROWS);
    const batch_values = encode_rows(encoder, batch_rows);
    scores.set(predict_matrix(api, booster, batch_values, batch_rows.length, encoder.feature_count), first_row);
    for (const batch_row of batch_rows) {
      contents.push(encoder.contents_of_row(batch_row, max_score));
      title_items.push(encoder.items_of_row(batch_row));
    }
    hooks.on_batch(first_row + batch_rows.length, total_rows);
  }
  return { scores, contents, title_items };
}
