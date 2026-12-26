//! One run over what is stored: every catalog title is ranked, by the model when enough listed rows can train and by
//! the general ranking otherwise. As the web's `read_build_request` and `build_for_request`.
use std::fmt;
use std::ops::DerefMut;

use rusqlite::Connection;
use serde_json::Value;

use super::booster_training::{TrainingError, TrainingSettings};
use super::build_recommendations::{
    BuildError, BuildObserver, BuildStage, RecommendationBuildInput, build_recommendations,
};
use super::general_fallback::{GeneralInput, GeneralStage, build_general_recommendations};
use super::recommendation_store::replace_recommendations;
use super::stored_feature_media::{StoredFeatureMedia, read_stored_feature_media};
use super::training_rows::{TrainingEntry, TrainingRowOptions, minimum_training_rows, select_training_rows};
use crate::slices::algorithm_filter::{excluded_features_of, read_algorithm_filter_records};
use crate::slices::user_list::{UserListEntry, read_user_list};

const CHILD_WEIGHT_OPTION: &str = "min_child_weight";
const SUBSAMPLE_OPTION: &str = "subsample";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunStage {
    Model(BuildStage),
    General(GeneralStage),
}

pub trait RunObserver: Send {
    fn is_cancelled(&self) -> bool;
    fn progressed(&mut self, stage: RunStage, share: f64);
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RunReport {
    pub ranked_count: usize,
    pub is_model_trained: bool,
}

#[derive(Debug)]
pub enum RunError {
    Cancelled,
    Store(rusqlite::Error),
    Settings(serde_json::Error),
    Build(BuildError),
}

impl fmt::Display for RunError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Cancelled => formatter.write_str("the run was cancelled"),
            Self::Store(error) => write!(formatter, "the store failed: {error}"),
            Self::Settings(error) => write!(formatter, "the training settings are unreadable: {error}"),
            Self::Build(error) => write!(formatter, "the model build failed: {error}"),
        }
    }
}

impl std::error::Error for RunError {}

impl From<rusqlite::Error> for RunError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Store(error)
    }
}

impl From<serde_json::Error> for RunError {
    fn from(error: serde_json::Error) -> Self {
        Self::Settings(error)
    }
}

impl From<BuildError> for RunError {
    fn from(error: BuildError) -> Self {
        match error {
            BuildError::Training(TrainingError::Cancelled) => Self::Cancelled,
            other => Self::Build(other),
        }
    }
}

struct ModelStages<'observer>(&'observer mut dyn RunObserver);

impl BuildObserver for ModelStages<'_> {
    fn is_cancelled(&self) -> bool {
        self.0.is_cancelled()
    }

    fn progressed(&mut self, stage: BuildStage, share: f64) {
        self.0.progressed(RunStage::Model(stage), share);
    }
}

/// A booster option as a number; a missing one is NaN, which the row minimum treats as unset.
fn number_option_of(settings: &TrainingSettings, option_name: &str) -> f64 {
    settings
        .booster_options
        .get(option_name)
        .and_then(Value::as_f64)
        .unwrap_or(f64::NAN)
}

/// The listed titles that are in the catalog; the three lists stay in step, as training rows are picked by position.
fn listed_rows_of(
    catalog: &StoredFeatureMedia,
    list_entries: &[UserListEntry],
) -> (Vec<usize>, Vec<f64>, Vec<TrainingEntry>) {
    let mut positions = Vec::new();
    let mut scores = Vec::new();
    let mut training_entries = Vec::new();
    for entry in list_entries {
        let found = catalog
            .media
            .binary_search_by_key(&entry.media_id, |media| media.media_id);
        if let Ok(position) = found {
            let score = f64::from(entry.score.get());
            positions.push(position);
            scores.push(score);
            training_entries.push(TrainingEntry {
                media_id: Some(entry.media_id),
                score,
                popularity: catalog.media[position].popularity.map(f64::from),
                relation_edges: catalog.relation_edges[position].clone(),
            });
        }
    }
    (positions, scores, training_entries)
}

/// The store is lent only to read the inputs and to write the result, so other reads go on while the model trains.
/// The old ranking stays when the run fails or is cancelled.
///
/// # Errors
/// The store fails, the model build fails, or the observer cancels.
pub fn run_recommendations<Store: DerefMut<Target = Connection>>(
    mut lend_store: impl FnMut() -> Store,
    observer: &mut dyn RunObserver,
) -> Result<RunReport, RunError> {
    let settings = TrainingSettings::from_contract()?;
    let (filter_records, catalog, user_list) = {
        let mut store = lend_store();
        (
            read_algorithm_filter_records(&store)?,
            read_stored_feature_media(&mut store)?,
            read_user_list(&mut store)?,
        )
    };
    let (listed_positions, user_scores, training_entries) = listed_rows_of(&catalog, &user_list.entries);
    let user_media: Vec<_> = listed_positions
        .iter()
        .map(|&position| catalog.media[position].clone())
        .collect();
    let minimum_rows = minimum_training_rows(TrainingRowOptions {
        min_child_weight: number_option_of(&settings, CHILD_WEIGHT_OPTION),
        subsample: number_option_of(&settings, SUBSAMPLE_OPTION),
    });
    let train_positions = select_training_rows(&training_entries, minimum_rows);
    let excluded_features = excluded_features_of(&filter_records);
    let trained_build = match train_positions.as_deref() {
        Some(train_positions) => build_recommendations(
            RecommendationBuildInput {
                pool: &catalog.media,
                user_media: &user_media,
                user_scores: &user_scores,
                train_positions,
                excluded_features: &excluded_features,
                value_choices: &filter_records,
                settings: &settings,
            },
            &mut ModelStages(&mut *observer),
        )?,
        None => None,
    };
    let is_model_trained = trained_build.is_some();
    let build = trained_build.unwrap_or_else(|| {
        build_general_recommendations(
            GeneralInput {
                pool: &catalog.media,
                user_media: &user_media,
                user_scores: &user_scores,
            },
            |stage, share| observer.progressed(RunStage::General(stage), share),
        )
    });
    if observer.is_cancelled() {
        return Err(RunError::Cancelled);
    }
    replace_recommendations(&mut lend_store(), &build)?;
    Ok(RunReport {
        ranked_count: build.records.len(),
        is_model_trained,
    })
}
