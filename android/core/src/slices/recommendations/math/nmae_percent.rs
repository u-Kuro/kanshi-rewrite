//! The mean error of the predictions as a part of the user's score range, as `nmae_percent.ts`.
use super::numeric_array_math::mean_of;
use super::score_range::{UNSCORED_SCORE, UserScoreRange};

const PERCENT_FULL: f64 = 100.0;

/// Only scored titles with a prediction are compared; none when there is nothing to compare.
#[must_use]
pub fn calculate_nmae_percent(actual: &[f64], predicted: &[f64], range: UserScoreRange) -> Option<f64> {
    let range_width = range.max - range.min;
    if range_width.is_nan() || range_width <= 0.0 {
        return None;
    }
    let errors: Vec<f64> = actual
        .iter()
        .zip(predicted)
        .filter(|&(&actual_score, predicted_score)| actual_score > UNSCORED_SCORE && predicted_score.is_finite())
        .map(|(actual_score, predicted_score)| (actual_score - predicted_score).abs() / range_width)
        .collect();
    let mean_error = mean_of(&errors);
    mean_error
        .is_finite()
        .then(|| (mean_error * PERCENT_FULL).clamp(0.0, PERCENT_FULL))
}
