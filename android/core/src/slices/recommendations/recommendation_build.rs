//! What a run gives and the steps both rankings share, as `build_recommendations.ts`.
use std::collections::HashMap;

use super::adjusted_score::calculate_adjusted_score;
use super::affinity_ranking::GroupAffinityRanking;
use super::encoder_contents::ContentItem;
use super::feature_media::FeatureMedia;
use super::math::score_range::is_scored_value;
use super::recommendation_record::{RecommendationCandidate, RecommendationEntry};
use super::score_modes::{MediaScoreModes, ScoreSource};
use super::title_items::TitleItems;
use crate::kernel::contracts::PercentScore;
use crate::slices::catalog::MediaId;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RecommendationSummary {
    pub weighted_score_mode: f64,
    pub anime_popularity_mode: f64,
    pub manga_popularity_mode: f64,
    pub novel_popularity_mode: f64,
    /// None when no model was trained.
    pub recommendation_error: Option<f64>,
}

/// Records, contents and title items are in pool order.
pub struct RecommendationBuild<'row> {
    pub records: Vec<RecommendationEntry>,
    pub summary: RecommendationSummary,
    pub pool_contents: Vec<Vec<ContentItem<'row>>>,
    pub rankings: Vec<GroupAffinityRanking>,
    pub title_items: Vec<TitleItems>,
}

#[must_use]
pub fn score_source_of(media: &FeatureMedia) -> ScoreSource {
    ScoreSource {
        format: media.format,
        weighted_score: media.weighted_score.map(PercentScore::get).map(f64::from),
        popularity: media.popularity.map(f64::from),
    }
}

#[must_use]
pub fn adjusted_scores_of(pool: &[ScoreSource], predicted_scores: &[f64], modes: &MediaScoreModes) -> Vec<f64> {
    pool.iter()
        .zip(predicted_scores)
        .map(|(&source, &score)| {
            if score.is_finite() {
                calculate_adjusted_score(score, source, modes)
            } else {
                f64::NAN
            }
        })
        .collect()
}

#[must_use]
pub fn candidates_of(
    pool: &[FeatureMedia],
    predicted_scores: &[f64],
    adjusted_scores: &[f64],
    user_media: &[FeatureMedia],
    user_scores: &[f64],
) -> Vec<RecommendationCandidate> {
    let listed_scores: HashMap<MediaId, f64> = user_media
        .iter()
        .map(|media| media.media_id)
        .zip(user_scores.iter().copied())
        .collect();
    pool.iter()
        .zip(predicted_scores.iter().zip(adjusted_scores))
        .map(|(media, (&predicted_score, &adjusted_score))| RecommendationCandidate {
            media_id: media.media_id,
            predicted_score,
            adjusted_score,
            user_score: listed_scores
                .get(&media.media_id)
                .copied()
                .filter(|&score| is_scored_value(score)),
        })
        .collect()
}

#[must_use]
pub fn scored_values_of(user_scores: &[f64]) -> Vec<f64> {
    user_scores
        .iter()
        .copied()
        .filter(|&score| is_scored_value(score))
        .collect()
}

#[must_use]
pub const fn summary_of(modes: &MediaScoreModes, error_percent: Option<f64>) -> RecommendationSummary {
    RecommendationSummary {
        weighted_score_mode: modes.weighted_score_mode,
        anime_popularity_mode: modes.popularity_mode_by_kind.anime,
        manga_popularity_mode: modes.popularity_mode_by_kind.manga,
        novel_popularity_mode: modes.popularity_mode_by_kind.novel,
        recommendation_error: error_percent,
    }
}
