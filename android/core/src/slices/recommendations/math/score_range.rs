//! The score range of a user and moving scores into it (`user_score_range.ts`, `score_range_remap.ts`).

/// The smallest adjusted score: the step between 1 and the next double, so that it is always above zero.
pub const SCORE_FLOOR: f64 = f64::EPSILON;
/// A list score at or below this counts as not scored.
pub const UNSCORED_SCORE: f64 = 0.0;
/// Where a user score range starts unless a lower score exists.
const LOWEST_SCORE_RANGE_MINIMUM: f64 = 0.1;
const TEN_POINT_MAXIMUM: f64 = 10.0;
/// The scales from the smallest up, below the hundred point scale.
const SCORE_SCALE_MAXIMUMS: [f64; 3] = [3.0, 5.0, TEN_POINT_MAXIMUM];
pub const LARGEST_SCORE_SCALE_MAXIMUM: f64 = 100.0;

#[must_use]
pub fn is_scored_value(score: f64) -> bool {
    score.is_finite() && score > UNSCORED_SCORE
}

/// The lowest and highest score a user can give, as far as their own scores show.
#[derive(Clone, Copy, Debug)]
pub struct UserScoreRange {
    pub min: f64,
    pub max: f64,
}

#[must_use]
pub fn infer_automatic_user_score_range(scores: &[f64]) -> UserScoreRange {
    let mut min = LOWEST_SCORE_RANGE_MINIMUM;
    let mut highest_score: Option<f64> = None;
    for score in scores.iter().copied().filter(|score| is_scored_value(*score)) {
        min = min.min(score);
        highest_score = Some(highest_score.map_or(score, |highest| highest.max(score)));
    }
    let max = highest_score.map_or(TEN_POINT_MAXIMUM, |highest| {
        SCORE_SCALE_MAXIMUMS
            .into_iter()
            .find(|scale_maximum| highest <= *scale_maximum)
            .unwrap_or(LARGEST_SCORE_SCALE_MAXIMUM)
    });
    UserScoreRange { min, max }
}

/// The change that moves scores into the range: new score = score * scale + offset.
struct LinearMap {
    scale: f64,
    offset: f64,
}

const IDENTITY_MAP: LinearMap = LinearMap {
    scale: 1.0,
    offset: 0.0,
};

/// Squeezes a spread wider than the range, else shifts a spread that sticks out, else changes nothing.
#[derive(Debug, Clone, Copy)]
pub struct FiniteExtent {
    pub lowest: f64,
    pub highest: f64,
}

/// Infinite and reversed when no value is finite.
#[must_use]
pub fn finite_extent_of(values: &[f64]) -> FiniteExtent {
    let mut extent = FiniteExtent {
        lowest: f64::INFINITY,
        highest: f64::NEG_INFINITY,
    };
    for value in values.iter().copied().filter(|value| value.is_finite()) {
        extent.lowest = extent.lowest.min(value);
        extent.highest = extent.highest.max(value);
    }
    extent
}

fn linear_map_into_range(scores: &[f64], range_maximum: f64) -> LinearMap {
    let FiniteExtent { lowest, highest } = finite_extent_of(scores);
    let available = range_maximum - SCORE_FLOOR;
    let span = highest - lowest;
    if !span.is_finite() || available <= 0.0 {
        return IDENTITY_MAP;
    }
    if span > available {
        let scale = available / span;
        return LinearMap {
            scale,
            offset: SCORE_FLOOR - lowest * scale,
        };
    }
    let offset = if lowest < SCORE_FLOOR {
        SCORE_FLOOR - lowest
    } else if highest > range_maximum {
        range_maximum - highest
    } else {
        0.0
    };
    LinearMap { scale: 1.0, offset }
}

/// The finite scores are squeezed or shifted as a whole, then each is clamped into the range; NaN becomes the floor.
#[must_use]
pub fn remap_scores_to_score_range(scores: &[f64], range_maximum: f64) -> Vec<f64> {
    let LinearMap { scale, offset } = linear_map_into_range(scores, range_maximum);
    scores
        .iter()
        .map(|score| {
            let moved = score * scale + offset;
            if moved.is_nan() {
                SCORE_FLOOR
            } else {
                // Not `clamp`: a range maximum below the floor wins over the floor.
                moved.max(SCORE_FLOOR).min(range_maximum)
            }
        })
        .collect()
}
