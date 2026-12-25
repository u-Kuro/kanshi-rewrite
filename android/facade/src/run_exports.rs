//! The recommendation run.
use std::sync::Arc;

use kanshi_core::slices::recommendations::{
    BuildStage, GeneralStage, PoolWorkStage, RunError, RunObserver, RunStage, run_recommendations,
};

use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;

/// The stages of a run, in the order the web counts them.
const STAGE_COUNT: f64 = 7.0;

#[uniffi::export(with_foreign)]
pub trait RunListener: Send + Sync {
    fn is_cancelled(&self) -> bool;
    /// From 0 to 1 over the whole run.
    fn progressed(&self, completed_share: f64);
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum RunOutcome {
    Ranked { ranked_count: u64, is_model_trained: bool },
    Cancelled,
}

fn stages_before(stage: RunStage) -> f64 {
    match stage {
        RunStage::Model(BuildStage::Pool(PoolWorkStage::Rows)) => 0.0,
        RunStage::Model(BuildStage::Pool(PoolWorkStage::ClusterFits)) => 1.0,
        RunStage::Model(BuildStage::Pool(PoolWorkStage::ClusterRowKeys)) => 2.0,
        RunStage::Model(BuildStage::TrainRounds) => 3.0,
        RunStage::Model(BuildStage::PredictBatches) => 4.0,
        RunStage::General(GeneralStage::Scores) => 5.0,
        RunStage::General(GeneralStage::Rescale) => 6.0,
    }
}

struct ListenerObserver(Arc<dyn RunListener>);

impl RunObserver for ListenerObserver {
    fn is_cancelled(&self) -> bool {
        self.0.is_cancelled()
    }

    fn progressed(&mut self, stage: RunStage, share: f64) {
        self.0.progressed((stages_before(stage) + share) / STAGE_COUNT);
    }
}

#[uniffi::export]
impl KanshiCore {
    /// Ranks the stored catalog for the stored list. Other calls go on while the model trains.
    ///
    /// # Errors
    /// The store fails or no ranking can be built; the old ranking stays.
    pub fn run_recommendations(&self, listener: Arc<dyn RunListener>) -> Result<RunOutcome, FacadeError> {
        match run_recommendations(|| self.locked_connection(), &mut ListenerObserver(listener)) {
            Ok(report) => Ok(RunOutcome::Ranked {
                ranked_count: report.ranked_count as u64,
                is_model_trained: report.is_model_trained,
            }),
            Err(RunError::Cancelled) => Ok(RunOutcome::Cancelled),
            Err(RunError::Store(error)) => Err(error.into()),
            Err(error) => Err(FacadeError::RunFailed {
                detail: error.to_string(),
            }),
        }
    }
}
