//! The stored rankings as the affinities screen draws them, as `affinity_view.ts` and `title_rankings.ts`.
use std::collections::{BTreeMap, BTreeSet};

use rusqlite::Connection;

use super::affinity_kind::AffinityKind;
use super::affinity_ranking::AffinityEntry;
use super::encoder_contents::ContentGroupName;
use super::name_order::compare_with_numbers;
use super::recommendation_store::{StoredRanking, read_affinity_rankings, read_title_items};
use crate::kernel::storage::StoredName;
use crate::slices::catalog::{MediaId, read_tag_ranks};

/// How one bar is drawn.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum BarStanding {
    /// The share is the bar's length, 0 to 1 of the strongest fed opinion in the whole group.
    Fed {
        affinity_value: f64,
        kind: AffinityKind,
        bar_share: f64,
    },
    /// Not fed to the model: no colour, value or bar, only the tag's rank when the view is of one title.
    Unfed { tag_rank: Option<u8> },
}

#[derive(Debug, PartialEq)]
pub struct AffinityBar {
    pub item_name: String,
    pub standing: BarStanding,
}

/// The bars of one feature group: the fed ones strongest opinion first, then those the model is not fed.
#[derive(Debug, PartialEq)]
pub struct GroupBars {
    pub group_name: String,
    pub bars: Vec<AffinityBar>,
}

/// The shares are measured before any kind is filtered out, so a bar keeps its length when the filter changes.
/// Unfed values list by tag rank, highest first, and by name where there is no rank.
pub(super) fn bars_of(ranking: StoredRanking, tag_ranks: &BTreeMap<String, u8>) -> GroupBars {
    let is_tag_group = ranking.group_name == ContentGroupName::Tags.wire_name();
    let (fed, unfed): (Vec<AffinityEntry>, Vec<AffinityEntry>) =
        ranking.entries.into_iter().partition(|entry| entry.contributes);
    let strongest = fed
        .iter()
        .fold(0.0_f64, |largest, entry| largest.max(entry.affinity_value.abs()));
    let mut ranked_names: Vec<(Option<u8>, String)> = unfed
        .into_iter()
        .map(|entry| {
            let tag_rank = tag_ranks.get(&entry.item_key).copied().filter(|_| is_tag_group);
            (tag_rank, entry.item_key)
        })
        .collect();
    ranked_names.sort_by(|(left_rank, left_name), (right_rank, right_name)| {
        right_rank
            .cmp(left_rank)
            .then_with(|| compare_with_numbers(left_name, right_name))
    });
    let fed_bars = fed.into_iter().map(|entry| AffinityBar {
        standing: BarStanding::Fed {
            affinity_value: entry.affinity_value,
            kind: entry.kind,
            bar_share: if strongest > 0.0 {
                entry.affinity_value.abs() / strongest
            } else {
                0.0
            },
        },
        item_name: entry.item_key,
    });
    let unfed_bars = ranked_names.into_iter().map(|(tag_rank, item_name)| AffinityBar {
        item_name,
        standing: BarStanding::Unfed { tag_rank },
    });
    GroupBars {
        group_name: ranking.group_name,
        bars: fed_bars.chain(unfed_bars).collect(),
    }
}

/// Every ranked group of the last run.
///
/// # Errors
/// `SQLite` fails, or a stored value cannot be read.
pub fn read_group_bars(connection: &Connection) -> rusqlite::Result<Vec<GroupBars>> {
    let no_tag_ranks = BTreeMap::new();
    Ok(read_affinity_rankings(connection)?
        .into_iter()
        .map(|ranking| bars_of(ranking, &no_tag_ranks))
        .collect())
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
    let tag_ranks = read_tag_ranks(&snapshot, media_id)?;
    Ok(read_affinity_rankings(&snapshot)?
        .into_iter()
        .filter_map(|mut ranking| {
            let owned: BTreeSet<&str> = item_groups
                .iter()
                .filter(|group| group.group_name == ranking.group_name)
                .flat_map(|group| group.item_names.iter().map(String::as_str))
                .collect();
            ranking.entries.retain(|entry| owned.contains(entry.item_key.as_str()));
            (!ranking.entries.is_empty()).then(|| bars_of(ranking, &tag_ranks))
        })
        .collect())
}
