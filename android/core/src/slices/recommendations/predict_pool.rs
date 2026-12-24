//! The predicted score, contents and items of every pool title, as `predict_pool.ts`.
use hessboost::prelude::BoostedModel;

use super::booster_prediction::predict_rows;
use super::booster_training::{TrainingError, stop_if_cancelled};
use super::encoder_contents::ContentItem;
use super::feature_encoder::FeatureEncoder;
use super::feature_row::FeatureRow;
use super::pool_statistics::PROGRESS_ROW_INTERVAL;
use super::title_items::TitleItems;
use super::training_matrix::{RowValueEncoder, encode_rows};
use super::work_observer::WorkObserver;

/// Every list is in the order of the pool.
pub struct PoolPrediction<'row> {
    pub scores: Vec<f64>,
    pub contents: Vec<Vec<ContentItem<'row>>>,
    pub title_items: Vec<TitleItems>,
}

/// In batches, so the values of the whole pool are never held at once.
pub fn predict_pool<'row, 'media: 'row>(
    model: &BoostedModel,
    encoder: &FeatureEncoder<'_, 'media>,
    pool_rows: &[FeatureRow<'row>],
    maximum_score: f64,
    observer: &mut dyn WorkObserver,
) -> Result<PoolPrediction<'row>, TrainingError> {
    let total_rows = pool_rows.len();
    let mut scores = Vec::with_capacity(total_rows);
    let mut contents = Vec::with_capacity(total_rows);
    let mut title_items = Vec::with_capacity(total_rows);
    for batch_rows in pool_rows.chunks(PROGRESS_ROW_INTERVAL) {
        stop_if_cancelled(observer)?;
        let batch_values = encode_rows(encoder, batch_rows);
        let predictions = predict_rows(model, &batch_values, encoder.feature_count())?;
        scores.extend(predictions.into_iter().map(f64::from));
        contents.extend(batch_rows.iter().map(|row| encoder.contents_of_row(row, maximum_score)));
        title_items.extend(batch_rows.iter().map(|row| encoder.items_of_row(row)));
        observer.progressed(scores.len(), total_rows);
    }
    Ok(PoolPrediction {
        scores,
        contents,
        title_items,
    })
}
