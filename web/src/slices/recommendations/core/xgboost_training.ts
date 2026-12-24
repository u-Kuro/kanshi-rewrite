import type { booster_options, boosting_api, boosting_matrix, boosting_model } from './xgboost_api';
import {
  BOOSTER_DEVICE_NAME,
  BOOSTER_THREAD_COUNT,
  BOOSTER_VERBOSITY,
  DEFAULT_BASE_SCORE,
  INVALID_ROUND_COUNT_MESSAGE,
  MISSING_VALUE,
  TRAINING_CANCELLED_MESSAGE,
} from './xgboost_constants';

/** The rows and labels one booster is trained on; the feature values are row by row. */
export interface training_input {
  readonly feature_values: Float32Array;
  readonly labels: Float32Array;
  readonly row_count: number;
  readonly column_count: number;
}

/** The number of rounds and the booster options of the caller (the fixed settings below win over the options). */
export interface training_params {
  readonly num_round: number;
  /** The top score of the scale the options were tuned on; labels are brought to it before training. */
  readonly model_score_max: number;
  readonly booster_options: booster_options;
}

/** Called after every round, and asked before every round whether to stop. */
export interface training_hooks {
  readonly on_round: (done_rounds: number, total_rounds: number) => void;
  readonly is_cancelled: () => boolean;
}

/** A trained booster and the matrix it was trained on; the caller disposes both. */
export interface trained_booster {
  readonly booster: boosting_model;
  readonly training_matrix: boosting_matrix;
}

/** Thrown when the hooks asked to stop; the booster and the matrix are already disposed. */
export class training_cancelled_error extends Error {
  constructor() {
    super(TRAINING_CANCELLED_MESSAGE);
  }
}

/** Throws training_cancelled_error when the caller asked to stop; one place for the check of the training rounds and of the prediction batches. */
export function throw_if_cancelled(is_cancelled: () => boolean): void {
  if (is_cancelled()) {
    throw new training_cancelled_error();
  }
}

/** The mean of the labels, or the default base score when there are none (old code: base_score). */
function label_mean_or_default(labels: Float32Array): number {
  if (labels.length === 0) {
    return DEFAULT_BASE_SCORE;
  }
  let label_sum = 0;
  for (const label of labels) {
    label_sum += label;
  }
  return label_sum / labels.length;
}

/** The options of the caller with the base score and the fixed settings, which win over the options (old code: makeXGBoostParams). */
function make_booster_params(options: booster_options, base_score: number): booster_options {
  return { ...options, base_score, device: BOOSTER_DEVICE_NAME, nthread: BOOSTER_THREAD_COUNT, verbosity: BOOSTER_VERBOSITY };
}

function run_rounds(booster: boosting_model, training_matrix: boosting_matrix, total_rounds: number, hooks: training_hooks): void {
  for (let round_index = 0; round_index < total_rounds; round_index += 1) {
    throw_if_cancelled(hooks.is_cancelled);
    booster.update(training_matrix, round_index);
    hooks.on_round(round_index + 1, total_rounds);
  }
}

function train_on_matrix(api: boosting_api, training_matrix: boosting_matrix, input: training_input, params: training_params, hooks: training_hooks): boosting_model {
  training_matrix.set_labels(input.labels);
  const booster = api.create_booster(make_booster_params(params.booster_options, label_mean_or_default(input.labels)), training_matrix);
  try {
    run_rounds(booster, training_matrix, params.num_round, hooks);
    return booster;
  } catch (error) {
    booster.dispose();
    throw error;
  }
}

/** Trains one booster. Any failure, and a stop asked by the hooks, disposes the booster and the matrix and then throws. */
export function train_booster(api: boosting_api, input: training_input, params: training_params, hooks: training_hooks): trained_booster {
  if (!Number.isInteger(params.num_round) || params.num_round <= 0) {
    throw new Error(INVALID_ROUND_COUNT_MESSAGE);
  }
  const training_matrix = api.create_matrix(input.feature_values, input.row_count, input.column_count, MISSING_VALUE);
  try {
    return { booster: train_on_matrix(api, training_matrix, input, params, hooks), training_matrix };
  } catch (error) {
    training_matrix.dispose();
    throw error;
  }
}
