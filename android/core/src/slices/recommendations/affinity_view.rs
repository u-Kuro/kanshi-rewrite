//! The stored rankings as the affinities screen draws them, as `affinity_view.ts` and `title_rankings.ts`.
use std::collections::BTreeSet;

use rusqlite::Connection;

use super::affinity_kind::AffinityKind;
use super::recommendation_store::{StoredRanking, read_affinity_rankings, read_title_items};
use crate::slices::catalog::MediaId;

/// One bar. The share is its length, 0 to 1 of the strongest opinion in the shown group.
#[derive(Debug, PartialEq)]
pub struct AffinityBar {
    pub item_name: String,
    pub affinity_value: f64,
    pub kind: AffinityKind,
    pub bar_share: f64,
}

/// The bars of one feature group, strongest opinion first.
#[derive(Debug, PartialEq)]
pub struct GroupBars {
    pub group_name: String,
    pub bars: Vec<AffinityBar>,
}

/// The shares are measured before any kind is filtered out, so a bar keeps its length when the filter changes.
fn bars_of(ranking: StoredRanking) -> GroupBars {
    let strongest = ranking
        .entries
        .iter()
        .fold(0.0_f64, |largest, entry| largest.max(entry.affinity_value.abs()));
    GroupBars {
        group_name: ranking.group_name,
        bars: ranking
            .entries
            .into_iter()
            .map(|entry| AffinityBar {
                bar_share: if strongest > 0.0 {
                    entry.affinity_value.abs() / strongest
                } else {
                    0.0
                },
                item_name: entry.item_key,
                affinity_value: entry.affinity_value,
                kind: entry.kind,
            })
            .collect(),
    }
}

/// Every ranked group of the last run.
///
/// # Errors
/// `SQLite` fails, or a stored value cannot be read.
pub fn read_group_bars(connection: &Connection) -> rusqlite::Result<Vec<GroupBars>> {
    Ok(read_affinity_rankings(connection)?.into_iter().map(bars_of).collect())
}

/// The ranking over only the items one title has. A group with none of them is left out.
///
/// # Errors
/// `SQLite` fails, or a stored value cannot be read.
pub fn read_title_bars(connection: &Connection, media_id: MediaId) -> rusqlite::Result<Vec<GroupBars>> {
    // One read transaction, so the items and the ranking belong to the same run.
    let snapshot = connection.unchecked_transaction()?;
    let Some(item_groups) = read_title_items(&snapshot, media_id)? else {
        return Ok(Vec::new());
    };
    Ok(read_affinity_rankings(&snapshot)?
        .into_iter()
        .filter_map(|mut ranking| {
            let owned: BTreeSet<&str> = item_groups
                .iter()
                .filter(|group| group.group_name == ranking.group_name)
                .flat_map(|group| group.item_names.iter().map(String::as_str))
                .collect();
            ranking.entries.retain(|entry| owned.contains(entry.item_key.as_str()));
            (!ranking.entries.is_empty()).then(|| bars_of(ranking))
        })
        .collect())
}
