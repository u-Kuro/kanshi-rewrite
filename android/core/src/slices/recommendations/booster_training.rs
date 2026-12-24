//! Trains one booster with rounds reported and a cancel check, as `xgboost_training.ts`, on hessboost.
use std::ops::ControlFlow;
use std::sync::Once;

use hessboost::prelude::{BoostedModel, DMatrix, HessboostError, Trainer, TrainingParams};
use serde::Deserialize;
use serde_json::{Map, Value};

use super::training_matrix::TrainingInput;
use super::work_observer::WorkObserver;

const TRAINING_SETTINGS_JSON: &str = include_str!("../../../../../contracts/training_params.json");
/// One thread, so the same rows always give the same model.
const BOOSTER_THREAD_COUNT: usize = 1;
const BOOSTER_DEVICE_NAME: &str = "cpu";
const BOOSTER_VERBOSITY: u8 = 0;
/// The base score of a booster trained without labels.
const DEFAULT_BASE_SCORE: f64 = 0.5;

/// The booster settings shared with the web (`contracts/training_params.json`).
#[derive(Debug, Clone, Deserialize)]
pub struct TrainingSettings {
    pub num_round: usize,
    pub model_score_max: f64,
    pub booster_options: Map<String, Value>,
}

impl TrainingSettings {
    pub fn from_contract() -> Result<Self, serde_json::Error> {
        serde_json::from_str(TRAINING_SETTINGS_JSON)
    }
}

#[derive(Debug)]
pub enum TrainingError {
    Cancelled,
    InvalidRoundCount,
    Booster(HessboostError),
}

impl From<HessboostError> for TrainingError {
    fn from(error: HessboostError) -> Self {
        Self::Booster(error)
    }
}

/// hessboost runs on rayon, whose shared pool is held to one thread too (no parallelism).
fn use_one_thread() {
    static ONE_THREAD_POOL: Once = Once::new();
    ONE_THREAD_POOL.call_once(|| {
        // It fails only when the pool is built already, and nothing else here builds it.
        let _ = rayon::ThreadPoolBuilder::new()
            .num_threads(BOOSTER_THREAD_COUNT)
            .build_global();
    });
}

fn label_mean_or_default(labels: &[f32]) -> f64 {
    let mut label_count = 0.0;
    let mut label_sum = 0.0;
    for &label in labels {
        label_count += 1.0;
        label_sum += f64::from(label);
    }
    if label_count > 0.0 {
        label_sum / label_count
    } else {
        DEFAULT_BASE_SCORE
    }
}

fn booster_params(settings: &TrainingSettings, labels: &[f32]) -> Result<TrainingParams, HessboostError> {
    let mut options = settings.booster_options.clone();
    for (name, value) in [
        ("base_score", Value::from(label_mean_or_default(labels))),
        ("device", Value::from(BOOSTER_DEVICE_NAME)),
        ("nthread", Value::from(BOOSTER_THREAD_COUNT)),
        ("verbosity", Value::from(BOOSTER_VERBOSITY)),
    ] {
        options.insert(name.to_owned(), value);
    }
    TrainingParams::from_xgboost(options)
}

pub fn stop_if_cancelled(observer: &dyn WorkObserver) -> Result<(), TrainingError> {
    if observer.is_cancelled() {
        return Err(TrainingError::Cancelled);
    }
    Ok(())
}

/// The observer is asked before every round whether to stop and told after it.
pub fn train_booster(
    input: &TrainingInput,
    settings: &TrainingSettings,
    observer: &mut dyn WorkObserver,
) -> Result<BoostedModel, TrainingError> {
    let total_rounds = settings.num_round;
    if total_rounds == 0 {
        return Err(TrainingError::InvalidRoundCount);
    }
    stop_if_cancelled(observer)?;
    use_one_thread();
    let training_matrix =
        DMatrix::from_dense(&input.feature_values, input.row_count, input.column_count)?.with_labels(&input.labels)?;
    let params = booster_params(settings, &input.labels)?;
    let mut is_cancelled = false;
    let model = Trainer::new(&params, &training_matrix, total_rounds)
        .on_round(|round| {
            let done_rounds = round.iteration() + 1;
            observer.progressed(done_rounds, total_rounds);
            is_cancelled = done_rounds < total_rounds && observer.is_cancelled();
            if is_cancelled {
                ControlFlow::Break(())
            } else {
                ControlFlow::Continue(())
            }
        })
        .train()?
        .model;
    // A stopped training still returns its partial model.
    if is_cancelled {
        return Err(TrainingError::Cancelled);
    }
    Ok(model)
}
