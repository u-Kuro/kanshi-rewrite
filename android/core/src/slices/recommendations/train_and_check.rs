//! Trains one booster and predicts the rows it learnt from, as `train_and_check.ts`.
use hessboost::prelude::BoostedModel;

use super::booster_prediction::predict_rows;
use super::booster_split_check::has_no_split;
use super::booster_training::{TrainingError, TrainingSettings, train_booster};
use super::training_matrix::TrainingInput;
use super::work_observer::WorkObserver;

pub struct TrainedModel {
    pub model: BoostedModel,
    pub training_predictions: Vec<f32>,
}

/// None when the model has no split.
pub fn train_and_check(
    input: &TrainingInput,
    settings: &TrainingSettings,
    observer: &mut dyn WorkObserver,
) -> Result<Option<TrainedModel>, TrainingError> {
    let model = train_booster(input, settings, observer)?;
    if has_no_split(&model) {
        return Ok(None);
    }
    let training_predictions = predict_rows(&model, &input.feature_values, input.column_count)?;
    Ok(Some(TrainedModel {
        model,
        training_predictions,
    }))
}
