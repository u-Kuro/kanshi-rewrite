//! Predicts encoded rows, as `xgboost_prediction.ts`.
use hessboost::prelude::{BoostedModel, HessboostError, Iterations};

/// One row at a time, so hessboost starts no parallel work.
pub fn predict_rows(
    model: &BoostedModel,
    feature_values: &[f32],
    column_count: usize,
) -> Result<Vec<f32>, HessboostError> {
    feature_values
        .chunks_exact(column_count)
        .map(|row| model.predict_row(row, Iterations::default()))
        .collect()
}
