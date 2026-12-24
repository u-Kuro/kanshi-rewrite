import type { boosting_api, boosting_model } from './xgboost_api';
import { has_no_split } from './xgboost_split_check';
import { train_booster } from './xgboost_training';
import type { training_hooks, training_input, training_params } from './xgboost_training';

/** A trained booster with its prediction for every row it was trained on. */
export interface trained_model {
  readonly booster: boosting_model;
  readonly training_predictions: Float32Array;
}

/**
 * Trains one booster and hands it to use together with its predictions for the training rows (old code: the try block of buildRecommendations).
 * Gives null, without calling use, when the model has no split and so can only predict one value (old code: hasNoSplit).
 * The booster and the training matrix are disposed after use, also when use or the prediction throws; a cancelled or failed training disposes them itself.
 */
export function with_trained_booster<used_result>(
  api: boosting_api,
  training_data: training_input,
  params: training_params,
  hooks: training_hooks,
  use: (model: trained_model) => used_result,
): used_result | null {
  const { booster, training_matrix } = train_booster(api, training_data, params, hooks);
  try {
    if (has_no_split(booster)) {
      return null;
    }
    return use({ booster, training_predictions: booster.predict(training_matrix) });
  } finally {
    booster.dispose();
    training_matrix.dispose();
  }
}
