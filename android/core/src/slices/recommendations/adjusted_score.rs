//! A predicted score lowered for little-known and low-rated media, as `adjusted_score.ts`.
use super::math::score_range::SCORE_FLOOR;
use super::score_modes::{MediaScoreModes, ScoreSource, positive_finite};

/// None when either side of the comparison is unknown.
fn scaled_when_below_reference(value: f64, observed: Option<f64>, reference: Option<f64>) -> Option<f64> {
    let (observed, reference) = positive_finite(observed).zip(positive_finite(reference))?;
    Some(if observed < reference && value > 0.0 {
        value * (observed / reference)
    } else {
        value
    })
}

/// Never below `SCORE_FLOOR`, which also stands for a media with nothing to weigh the score by.
#[must_use]
pub fn calculate_adjusted_score(score: f64, media: ScoreSource, modes: &MediaScoreModes) -> f64 {
    let by_weighted_score = scaled_when_below_reference(score, media.weighted_score, Some(modes.weighted_score_mode));
    let by_popularity = scaled_when_below_reference(
        by_weighted_score.unwrap_or(score),
        media.popularity,
        Some(modes.popularity_threshold_for(media.format)),
    );
    positive_finite(by_popularity.or(by_weighted_score)).unwrap_or(SCORE_FLOOR)
}
