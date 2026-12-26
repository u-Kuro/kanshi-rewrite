//! Ranks the pool for one user: fits, trains one booster and predicts, as `build_recommendations.ts`.
use std::fmt;

use super::booster_training::{TrainingError, TrainingSettings};
use super::decimal_season_year::decimal_season_year_of;
use super::feature_encoder::{EncoderFitInput, FeatureEncoder, fit_list_evidence, item_values_of_bases};
use super::feature_media::FeatureMedia;
use super::feature_row::{FeatureRow, build_feature_row};
use super::math::cluster_keys::ClusterFitError;
use super::math::nmae_percent::calculate_nmae_percent;
use super::math::score_range::{UserScoreRange, infer_automatic_user_score_range, remap_scores_to_score_range};
use super::pool_statistics::{PoolWorkStage, fit_pool_statistics};
use super::predict_pool::predict_pool;
use super::recommendation_build::{
    RecommendationBuild, adjusted_scores_of, candidates_of, score_source_of, scored_values_of, summary_of,
};
use super::recommendation_record::assign_recommendation_levels;
use super::score_modes::{ScoreSource, collect_media_score_modes};
use super::train_and_check::train_and_check;
use super::training_matrix::build_training_input;
use super::value_contribution::ValueContribution;
use super::work_observer::{WorkObserver, share_of};
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFilterRecord};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BuildStage {
    Pool(PoolWorkStage),
    TrainRounds,
    PredictBatches,
}

/// Training and prediction stop when asked; the pool statistics do not.
pub trait BuildObserver: Send {
    fn is_cancelled(&self) -> bool;
    fn progressed(&mut self, stage: BuildStage, share: f64);
}

#[derive(Debug)]
pub enum BuildError {
    Clusters(ClusterFitError),
    Training(TrainingError),
    /// A train position is outside the listed titles, or a base has no values.
    InvalidInput,
}

impl fmt::Display for BuildError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Clusters(error) => write!(formatter, "the number clusters could not be fitted: {error:?}"),
            Self::Training(error) => write!(formatter, "the training failed: {error:?}"),
            Self::InvalidInput => formatter.write_str("the titles to train on do not match the list"),
        }
    }
}

impl std::error::Error for BuildError {}

impl From<TrainingError> for BuildError {
    fn from(error: TrainingError) -> Self {
        Self::Training(error)
    }
}

#[derive(Debug, Clone, Copy)]
pub struct RecommendationBuildInput<'input> {
    pub pool: &'input [FeatureMedia],
    /// Every listed title, in list order.
    pub user_media: &'input [FeatureMedia],
    pub user_scores: &'input [f64],
    pub train_positions: &'input [usize],
    /// The features switched off whole.
    pub excluded_features: &'input [AlgorithmFeature],
    /// The values included or excluded one by one.
    pub value_choices: &'input [AlgorithmFilterRecord],
    pub settings: &'input TrainingSettings,
}

struct StageObserver<'observer> {
    observer: &'observer mut dyn BuildObserver,
    stage: BuildStage,
}

impl WorkObserver for StageObserver<'_> {
    fn is_cancelled(&self) -> bool {
        self.observer.is_cancelled()
    }

    fn progressed(&mut self, done: usize, total: usize) {
        self.observer.progressed(self.stage, share_of(done, total));
    }
}

/// None when the model has no split; the caller then runs the general fallback.
///
/// # Errors
/// When a fit or the training fails, or the training is cancelled.
pub fn build_recommendations<'input>(
    input: RecommendationBuildInput<'input>,
    observer: &mut dyn BuildObserver,
) -> Result<Option<RecommendationBuild<'input>>, BuildError> {
    let user_rows: Vec<FeatureRow<'input>> = input.user_media.iter().map(row_of_media).collect();
    let scored_user_values = scored_values_of(input.user_scores);
    let score_range = infer_automatic_user_score_range(&scored_user_values);
    let statistics = fit_pool_statistics(input.pool, row_of_media, |stage, share| {
        observer.progressed(BuildStage::Pool(stage), share);
    })
    .map_err(BuildError::Clusters)?;
    let fit_input = EncoderFitInput {
        statistics: &statistics,
        user_rows: &user_rows,
        user_scores: input.user_scores,
        train_positions: input.train_positions,
        score_maximum: score_range.max,
    };
    let evidence = fit_list_evidence(fit_input);
    let values = item_values_of_bases(&statistics, &evidence);
    let contribution = ValueContribution::new(input.excluded_features, input.value_choices);
    let encoder = FeatureEncoder::new(fit_input, &values, contribution).ok_or(BuildError::InvalidInput)?;
    let scale_factor = input.settings.model_score_max / score_range.max;
    let model_scores: Vec<f64> = input.user_scores.iter().map(|score| score * scale_factor).collect();
    let training_input = build_training_input(&encoder, &user_rows, &model_scores, input.train_positions)
        .ok_or(BuildError::InvalidInput)?;
    let mut training_observer = StageObserver {
        observer: &mut *observer,
        stage: BuildStage::TrainRounds,
    };
    let Some(trained) = train_and_check(&training_input, input.settings, &mut training_observer)? else {
        return Ok(None);
    };
    let pool_rows: Vec<FeatureRow<'input>> = input.pool.iter().map(row_of_media).collect();
    let mut prediction_observer = StageObserver {
        observer,
        stage: BuildStage::PredictBatches,
    };
    let prediction = predict_pool(
        &trained.model,
        &encoder,
        &pool_rows,
        score_range.max,
        &mut prediction_observer,
    )?;
    let sources: Vec<ScoreSource> = input.pool.iter().map(score_source_of).collect();
    let modes = collect_media_score_modes(&sources);
    let pool_scores: Vec<f64> = prediction.scores.iter().map(|score| score / scale_factor).collect();
    let candidates = candidates_of(
        input.pool,
        &remap_scores_to_score_range(&pool_scores, score_range.max),
        &remap_scores_to_score_range(&adjusted_scores_of(&sources, &pool_scores, &modes), score_range.max),
        input.user_media,
        input.user_scores,
    );
    let model_range = UserScoreRange {
        min: score_range.min * scale_factor,
        max: input.settings.model_score_max,
    };
    let error_percent = calculate_nmae_percent(
        &widened(&training_input.labels),
        &widened(&trained.training_predictions),
        model_range,
    );
    Ok(Some(RecommendationBuild {
        records: assign_recommendation_levels(&candidates, &scored_user_values),
        summary: summary_of(&modes, error_percent),
        pool_contents: prediction.contents,
        rankings: encoder.rank_affinities(score_range.max),
        title_items: prediction.title_items,
    }))
}

fn row_of_media(media: &FeatureMedia) -> FeatureRow<'_> {
    build_feature_row(media, decimal_season_year_of(media))
}

fn widened(values: &[f32]) -> Vec<f64> {
    values.iter().copied().map(f64::from).collect()
}
