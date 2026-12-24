//! Whether an item is a favourite or disliked, as `affinity_kind.ts`.
use super::list_evidence::LIKED_SCORE_SHARE;
use super::number_range_labels::fixed_text;
use crate::kernel::storage::stored_enum;

const CONTENT_FAVORITE_SHARE: f64 = LIKED_SCORE_SHARE;
const CONTENT_DISLIKED_SHARE: f64 = 1.0 - CONTENT_FAVORITE_SHARE;
const CONTENT_MIN_VALUE: f64 = 0.01;
const CONTENT_DECIMAL_PLACES: u8 = 2;
const TASTE_SPAN_WIDTH: f64 = 2.0;

stored_enum!(AffinityKind {
    Favorite = "favorite",
    Other = "other",
    Disliked = "disliked",
});

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MeasuredTaste {
    pub affinity_value: f64,
    pub kind: AffinityKind,
}

#[must_use]
pub fn kind_of_taste(taste: f64, has_liked_title: bool) -> AffinityKind {
    if taste <= CONTENT_DISLIKED_SHARE {
        AffinityKind::Disliked
    } else if taste >= CONTENT_FAVORITE_SHARE && has_liked_title {
        AffinityKind::Favorite
    } else {
        AffinityKind::Other
    }
}

/// An item value (0.5 neutral) scaled to the top score of the user; none when the scaled value is too small to list.
#[must_use]
pub fn measure_taste(taste: f64, has_liked_title: bool, maximum_score: f64) -> Option<MeasuredTaste> {
    let scaled_value = (TASTE_SPAN_WIDTH * taste - 1.0) * maximum_score;
    if scaled_value.abs() < CONTENT_MIN_VALUE || scaled_value.is_nan() {
        return None;
    }
    Some(MeasuredTaste {
        affinity_value: fixed_text(scaled_value, CONTENT_DECIMAL_PLACES).parse().ok()?,
        kind: kind_of_taste(taste, has_liked_title),
    })
}
