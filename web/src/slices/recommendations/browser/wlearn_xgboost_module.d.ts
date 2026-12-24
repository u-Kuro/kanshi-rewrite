/** The part of the CommonJS package @wlearn/xgboost 0.3.0 that this app uses; the package ships no types. */
declare module '@wlearn/xgboost' {
  export class DMatrix {
    constructor(feature_values: Float32Array, options: { readonly nrow: number; readonly ncol: number; readonly missing: number });
    dispose(): void;
    setLabel(labels: Float32Array): void;
  }

  export class Booster {
    constructor(params: Readonly<Record<string, number | string | boolean>>, cache: readonly DMatrix[]);
    dispose(): void;
    update(training_matrix: DMatrix, iteration: number): void;
    predict(prediction_matrix: DMatrix): Float32Array;
    saveModel(format: string): Uint8Array;
  }

  export function loadXGB(): Promise<unknown>;
}
