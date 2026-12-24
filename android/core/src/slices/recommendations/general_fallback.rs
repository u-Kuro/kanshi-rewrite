//! Ranks the pool without a personal model, as `general_fallback.ts`.
use super::feature_media::FeatureMedia;
use super::math::numeric_array_math::mean_or_zero;
use super::math::score_range::{FiniteExtent, LARGEST_SCORE_SCALE_MAXIMUM, SCORE_FLOOR, finite_extent_of};
use super::recommendation_build::{
    RecommendationBuild, adjusted_scores_of, candidates_of, score_source_of, scored_values_of, summary_of,
};
use super::recommendation_record::assign_recommendation_levels;
use super::score_modes::{ScoreSource, collect_media_score_modes, positive_finite};
use super::work_observer::share_of;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GeneralStage {
    Scores,
    Rescale,
}

#[derive(Debug, Clone, Copy)]
pub struct GeneralInput<'input> {
    pub pool: &'input [FeatureMedia],
    pub user_media: &'input [FeatureMedia],
    pub user_scores: &'input [f64],
}

/// The weighted score times the share of favourites in the popularity, at most 1.
#[must_use]
pub fn calculate_general_score(media: &FeatureMedia) -> f64 {
    let source = score_source_of(media);
    let general_score = positive_finite(source.weighted_score)
        .zip(positive_finite(source.popularity))
        .zip(positive_finite(media.favourites.map(f64::from)))
        .map(|((weighted_score, popularity), favourites)| favourites.min(popularity) / popularity * weighted_score);
    positive_finite(general_score).unwrap_or(SCORE_FLOOR)
}

/// A deviation around the mean of the weighted scores, kept inside the score floor and the largest scale.
fn target_span_of(weighted_scores: &[f64]) -> FiniteExtent {
    let mean = mean_or_zero(weighted_scores);
    let squares: Vec<f64> = weighted_scores
        .iter()
        .map(|score| (score - mean) * (score - mean))
        .collect();
    let deviation = mean_or_zero(&squares).sqrt();
    FiniteExtent {
        lowest: deviation.min(mean - deviation).max(SCORE_FLOOR),
        highest: (LARGEST_SCORE_SCALE_MAXIMUM - deviation)
            .max(mean + deviation)
            .min(LARGEST_SCORE_SCALE_MAXIMUM),
    }
}

/// An empty source span gives the middle of the target span.
fn rescaled(values: &[f64], target: FiniteExtent) -> Vec<f64> {
    let source = finite_extent_of(values);
    let source_span = source.highest - source.lowest;
    values
        .iter()
        .map(|value| {
            if source_span <= 0.0 {
                mean_or_zero(&[target.lowest, target.highest])
            } else {
                (value - source.lowest) * (target.highest - target.lowest) / source_span + target.lowest
            }
        })
        .collect()
}

#[must_use]
pub fn build_general_recommendations(
    input: GeneralInput<'_>,
    mut on_progress: impl FnMut(GeneralStage, f64),
) -> RecommendationBuild<'static> {
    let sources: Vec<ScoreSource> = input.pool.iter().map(score_source_of).collect();
    let modes = collect_media_score_modes(&sources);
    let pool_size = input.pool.len();
    let general_scores: Vec<f64> = input
        .pool
        .iter()
        .enumerate()
        .map(|(position, media)| {
            on_progress(GeneralStage::Scores, share_of(position, pool_size));
            calculate_general_score(media)
        })
        .collect();
    on_progress(GeneralStage::Scores, 1.0);
    let weighted_scores: Vec<f64> = sources
        .iter()
        .filter_map(|source| positive_finite(source.weighted_score))
        .collect();
    let target = target_span_of(&weighted_scores);
    let candidates = candidates_of(
        input.pool,
        &rescaled(&general_scores, target),
        &rescaled(&adjusted_scores_of(&sources, &general_scores, &modes), target),
        input.user_media,
        input.user_scores,
    );
    on_progress(GeneralStage::Rescale, 1.0);
    RecommendationBuild {
        records: assign_recommendation_levels(&candidates, &scored_values_of(input.user_scores)),
        summary: summary_of(&modes, None),
        pool_contents: Vec::new(),
        rankings: Vec::new(),
        title_items: Vec::new(),
    }
}
