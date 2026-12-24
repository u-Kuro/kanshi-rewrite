//! What the filters need besides the filters and the stored media, as `media_filter_context.ts` holds it for the web.
use std::collections::BTreeMap;

use serde_json::Value;

use crate::slices::catalog::MediaId;

/// The part of a stored airing row the released episode count reads. The caller passes the rows in, because the airing
/// slice depends on this one.
#[derive(Debug, Clone, Copy)]
pub struct RelationAiringRow {
    pub media_id: MediaId,
    pub episode: u32,
    pub airing_at_seconds: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaFilterContext {
    pub(super) reference_season_index: u32,
    /// A JSON object: per media id, the highest episode the airing rows show as released.
    pub(super) released_episodes: String,
}

/// A released episode is one that has aired, or one before the soonest upcoming row.
fn released_episodes(airing_rows: &[RelationAiringRow], now_seconds: i64) -> BTreeMap<MediaId, u32> {
    let mut ordered_rows = airing_rows.to_vec();
    ordered_rows.sort_unstable_by_key(|row| (row.airing_at_seconds, row.episode));
    let (aired_rows, upcoming_rows): (Vec<_>, Vec<_>) = ordered_rows
        .into_iter()
        .partition(|row| row.airing_at_seconds <= now_seconds);
    let mut released = BTreeMap::new();
    for row in aired_rows {
        let highest = released.entry(row.media_id).or_insert(row.episode);
        *highest = row.episode.max(*highest);
    }
    let mut next_episodes = BTreeMap::new();
    for row in upcoming_rows {
        next_episodes.entry(row.media_id).or_insert(row.episode);
    }
    for (media_id, next_episode) in next_episodes {
        let before_next = next_episode.saturating_sub(1);
        let highest = released.entry(media_id).or_insert(before_next);
        *highest = before_next.max(*highest);
    }
    released
}

impl MediaFilterContext {
    #[must_use]
    pub fn new(reference_season_index: u32, airing_rows: &[RelationAiringRow], now_seconds: i64) -> Self {
        let released = released_episodes(airing_rows, now_seconds)
            .into_iter()
            .map(|(media_id, episode)| (media_id.to_string(), Value::from(episode)))
            .collect();
        Self {
            reference_season_index,
            released_episodes: Value::Object(released).to_string(),
        }
    }
}
