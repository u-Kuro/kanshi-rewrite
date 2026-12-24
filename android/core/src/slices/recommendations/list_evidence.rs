//! The evidence of a list per pool row, as `list_evidence.ts`.
use std::collections::HashMap;

use super::smoothed_picks::smoothed_picks;
use crate::slices::catalog::MediaId;

/// A score at or above this share of the score maximum counts as liked.
pub const LIKED_SCORE_SHARE: f64 = 0.7;

/// What of the pool the evidence is laid over.
#[derive(Debug, Clone, Copy)]
pub struct EvidenceLayout<'pool> {
    pub row_of_media_id: &'pool HashMap<MediaId, usize>,
    pub media_rows: &'pool [Vec<usize>],
    pub bin_of_row: &'pool [u32],
}

#[derive(Debug, Clone)]
pub struct ListEvidence {
    pub picked: Vec<bool>,
    pub fitted: Vec<bool>,
    pub high: Vec<bool>,
    pub expected_pick_share: Vec<f64>,
}

/// The score of a listed title is NaN when the title is not fitted: it is still picked. A listed title that is not
/// in the pool is skipped.
#[must_use]
pub fn collect_list_evidence(
    layout: EvidenceLayout<'_>,
    listed_scores: &[(MediaId, f64)],
    score_maximum: f64,
) -> ListEvidence {
    let row_count = layout.bin_of_row.len();
    let mut picked = vec![false; row_count];
    let mut fitted = vec![false; row_count];
    let mut high = vec![false; row_count];
    let liked_score_floor = LIKED_SCORE_SHARE * score_maximum;
    for (media_id, score) in listed_scores {
        let Some(&row) = layout.row_of_media_id.get(media_id) else {
            continue;
        };
        picked[row] = true;
        if score.is_nan() {
            continue;
        }
        fitted[row] = true;
        if *score >= liked_score_floor {
            high[row] = true;
        }
    }
    let expected_pick_share = smoothed_picks(layout.media_rows, layout.bin_of_row, &picked);
    ListEvidence {
        picked,
        fitted,
        high,
        expected_pick_share,
    }
}
