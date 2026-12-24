//! Which scored titles train the model, as `training_rows.ts`.
use std::collections::HashSet;

use crate::kernel::anilist_enums::MediaRelationType;
use crate::slices::catalog::MediaId;

/// A list score at or below this counts as not scored.
const UNSCORED_SCORE: f64 = 0.0;
/// A side needs at least one row, whatever a tiny child weight says.
const MINIMUM_ROWS_PER_SIDE: f64 = 1.0;
/// The row sample rate that keeps every row.
const FULL_SAMPLE_RATE: f64 = 1.0;

/// One link from a title to another title.
#[derive(Debug, Clone, Copy)]
pub struct RelationEdge {
    pub relation_type: MediaRelationType,
    pub related_media_id: Option<MediaId>,
}

/// One list entry as the training selection sees it; a score that is not finite counts as not scored.
#[derive(Debug, Clone)]
pub struct TrainingEntry {
    pub media_id: Option<MediaId>,
    pub score: f64,
    pub popularity: Option<f64>,
    pub relation_edges: Vec<RelationEdge>,
}

/// A scored entry that may train, with its position among the entries that have a media id.
#[derive(Debug, Clone, Copy)]
pub struct TrainingCandidate<'entry> {
    pub row_index: usize,
    pub media_id: MediaId,
    pub score: f64,
    pub popularity: Option<f64>,
    pub relation_edges: &'entry [RelationEdge],
}

/// The booster options that decide how few rows can still be trained on.
#[derive(Debug, Clone, Copy)]
pub struct TrainingRowOptions {
    pub min_child_weight: f64,
    pub subsample: f64,
}

/// The fewest scored rows a model can be trained on: rows one side needs, on both sides, thinned by the row sample
/// rate.
#[must_use]
#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a whole number of at least 2, and the cast saturates"
)]
pub fn minimum_training_rows(options: TrainingRowOptions) -> usize {
    let child_weight = if options.min_child_weight.is_finite() {
        options.min_child_weight
    } else {
        MINIMUM_ROWS_PER_SIDE
    };
    let rows_per_side = child_weight.max(MINIMUM_ROWS_PER_SIDE).ceil();
    let sample_rate = if options.subsample > 0.0 && options.subsample <= FULL_SAMPLE_RATE {
        options.subsample
    } else {
        FULL_SAMPLE_RATE
    };
    ((rows_per_side + rows_per_side) / sample_rate).ceil() as usize
}

/// A title with unknown popularity sorts after every known one.
fn popularity_rank(popularity: Option<f64>) -> f64 {
    popularity
        .filter(|value| !value.is_nan() && *value != 0.0)
        .unwrap_or(f64::NEG_INFINITY)
}

/// The relation types that make two titles one story, so only one of them trains.
fn is_same_story(relation_type: MediaRelationType) -> bool {
    matches!(
        relation_type,
        MediaRelationType::Source
            | MediaRelationType::Adaptation
            | MediaRelationType::Prequel
            | MediaRelationType::Sequel
            | MediaRelationType::Parent
            | MediaRelationType::SideStory
            | MediaRelationType::Summary
            | MediaRelationType::Compilation
            | MediaRelationType::Contains
            | MediaRelationType::Alternative
            | MediaRelationType::SpinOff
    )
}

/// The row indices that train, best score first (ties: more popular, then earlier); a title is skipped when a better
/// one already stands for it or lists it as a same story relation.
#[must_use]
pub fn deduplicate_related_scored_entries(candidates: &[TrainingCandidate<'_>]) -> Vec<usize> {
    let mut sorted = candidates.to_vec();
    sorted.sort_by(|first, second| {
        second
            .score
            .total_cmp(&first.score)
            .then_with(|| popularity_rank(second.popularity).total_cmp(&popularity_rank(first.popularity)))
            .then_with(|| first.row_index.cmp(&second.row_index))
    });
    let mut represented_ids = HashSet::new();
    let mut row_indices = Vec::new();
    for candidate in sorted {
        if represented_ids.insert(candidate.media_id) {
            row_indices.push(candidate.row_index);
            represented_ids.extend(
                candidate
                    .relation_edges
                    .iter()
                    .filter(|edge| is_same_story(edge.relation_type))
                    .filter_map(|edge| edge.related_media_id),
            );
        }
    }
    row_indices
}

/// The row indices to train on, or none when too few scored titles remain, before or after the same story filter.
/// The row index counts only entries that have a media id.
#[must_use]
pub fn select_training_rows(entries: &[TrainingEntry], minimum_rows: usize) -> Option<Vec<usize>> {
    let candidates: Vec<TrainingCandidate<'_>> = entries
        .iter()
        .filter_map(|entry| entry.media_id.map(|media_id| (media_id, entry)))
        .enumerate()
        .filter(|(_, (_, entry))| entry.score.is_finite() && entry.score > UNSCORED_SCORE)
        .map(|(row_index, (media_id, entry))| TrainingCandidate {
            row_index,
            media_id,
            score: entry.score,
            popularity: entry.popularity,
            relation_edges: &entry.relation_edges,
        })
        .collect();
    if candidates.len() < minimum_rows {
        return None;
    }
    let training_indices = deduplicate_related_scored_entries(&candidates);
    (training_indices.len() >= minimum_rows).then_some(training_indices)
}
