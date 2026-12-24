import { Booster, DMatrix, loadXGB } from '@wlearn/xgboost';
import type { boosting_api, boosting_matrix, boosting_model } from '../core/xgboost_api';
import { UTF8_LABEL } from '../../../kernel';
import { WLEARN_JSON_MODEL_FORMAT } from './wlearn_boosting_constants';

/** A matrix that wlearn holds; native_matrix is the wlearn object itself. */
class wlearn_boosting_matrix implements boosting_matrix {
  readonly native_matrix: DMatrix;

  constructor(native_matrix: DMatrix) {
    this.native_matrix = native_matrix;
  }

  set_labels(labels: Float32Array): void {
    this.native_matrix.setLabel(labels);
  }

  dispose(): void {
    this.native_matrix.dispose();
  }
}

function native_matrix_of(matrix: boosting_matrix): DMatrix {
  if (matrix instanceof wlearn_boosting_matrix) {
    return matrix.native_matrix;
  }
  throw new TypeError('The matrix was not created by the wlearn boosting api');
}

/** A booster that wlearn holds. */
class wlearn_boosting_model implements boosting_model {
  readonly native_booster: Booster;

  constructor(native_booster: Booster) {
    this.native_booster = native_booster;
  }

  update(training_matrix: boosting_matrix, round_index: number): void {
    this.native_booster.update(native_matrix_of(training_matrix), round_index);
  }

  predict(prediction_matrix: boosting_matrix): Float32Array {
    return this.native_booster.predict(native_matrix_of(prediction_matrix));
  }

  save_model_json(): string {
    return new TextDecoder(UTF8_LABEL, { fatal: true }).decode(this.native_booster.saveModel(WLEARN_JSON_MODEL_FORMAT));
  }

  dispose(): void {
    this.native_booster.dispose();
  }
}

const wlearn_boosting_api: boosting_api = {
  create_matrix: (row_major_feature_values, matrix_row_count, matrix_column_count, missing_cell_value) =>
    new wlearn_boosting_matrix(new DMatrix(row_major_feature_values, { nrow: matrix_row_count, ncol: matrix_column_count, missing: missing_cell_value })),
  create_booster: (options, training_matrix) => new wlearn_boosting_model(new Booster(options, [native_matrix_of(training_matrix)])),
};

/** Loads the embedded wasm once (wlearn keeps a singleton, so later calls are cheap) and gives the boosting api that the recommendation core runs on. */
export async function load_boosting_api(): Promise<boosting_api> {
  await loadXGB();
  return wlearn_boosting_api;
}
