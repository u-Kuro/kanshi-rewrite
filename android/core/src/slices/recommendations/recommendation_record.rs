//! One stored model result and its level, as `recommendation_record.ts` and `recommendation_records.ts`.
use super::math::numeric_array_math::mean_or_zero;
use crate::kernel::storage::stored_enum;
use crate::slices::catalog::MediaId;

stored_enum!(RecommendationLevel {
    NotRecommended = "not_recommended",
    AboveAllMediaMean = "above_all_media_mean",
    AboveLikedMediaMean = "above_liked_media_mean",
});

/// A predicted media before it gets its level.
#[derive(Debug, Clone, Copy)]
pub struct RecommendationCandidate {
    pub media_id: MediaId,
    pub predicted_score: f64,
    pub adjusted_score: f64,
    pub user_score: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RecommendationEntry {
    pub media_id: MediaId,
    pub predicted_score: f64,
    pub adjusted_score: f64,
    pub level: RecommendationLevel,
}

/// The mean predicted score of the media the user scored above their own mean; none without such a media.
fn liked_media_mean_of(candidates: &[RecommendationCandidate], mean_user_score: f64) -> Option<f64> {
    let liked_scores: Vec<f64> = candidates
        .iter()
        .filter(|candidate| candidate.user_score.is_some_and(|score| score > mean_user_score))
        .map(|candidate| candidate.predicted_score)
        .collect();
    (!liked_scores.is_empty()).then(|| mean_or_zero(&liked_scores))
}

#[must_use]
pub fn assign_recommendation_levels(
    candidates: &[RecommendationCandidate],
    user_scores: &[f64],
) -> Vec<RecommendationEntry> {
    let predicted_scores: Vec<f64> = candidates.iter().map(|candidate| candidate.predicted_score).collect();
    let all_media_mean = mean_or_zero(&predicted_scores);
    let liked_media_mean = liked_media_mean_of(candidates, mean_or_zero(user_scores));
    candidates
        .iter()
        .map(|candidate| {
            let level = if liked_media_mean.is_some_and(|mean| candidate.predicted_score > mean) {
                RecommendationLevel::AboveLikedMediaMean
            } else if candidate.predicted_score > all_media_mean {
                RecommendationLevel::AboveAllMediaMean
            } else {
                RecommendationLevel::NotRecommended
            };
            RecommendationEntry {
                media_id: candidate.media_id,
                predicted_score: candidate.predicted_score,
                adjusted_score: candidate.adjusted_score,
                level,
            }
        })
        .collect()
}
