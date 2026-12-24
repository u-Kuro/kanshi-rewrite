export type matrix_arguments = [feature_values: Float32Array, row_count: number, column_count: number, missing_value: number];

/** A value the boosting library accepts for one booster option. */
export type booster_option_value = number | string | boolean;
/** Booster options by name. */
export type booster_options = Readonly<Record<string, booster_option_value>>;

/** A matrix of feature values the boosting library holds; it must be disposed when no longer needed. */
export interface boosting_matrix {
  set_labels(labels: Float32Array): void;
  dispose(): void;
}

/** A booster the boosting library holds; it must be disposed when no longer needed. */
export interface boosting_model {
  update(training_matrix: boosting_matrix, round_index: number): void;
  predict(prediction_matrix: boosting_matrix): Float32Array;
  save_model_json(): string;
  dispose(): void;
}

/** The boosting library as this slice needs it; the adapter of the worker maps the real library onto it. */
export interface boosting_api {
  /** The feature values are row by row; a cell equal to missing_value has no value. */
  create_matrix(...matrix_inputs: matrix_arguments): boosting_matrix;
  create_booster(options: booster_options, training_matrix: boosting_matrix): boosting_model;
}
