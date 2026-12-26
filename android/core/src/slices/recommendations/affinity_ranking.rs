//! The items of a group ranked by how strong the opinion on them is, as `affinity_ranking.ts`.
use super::affinity_kind::{AffinityKind, MeasuredTaste, measure_taste};
use super::base_sources::BaseSource;
use super::encoder_contents::{BandTasteSource, ContentGroup};
use super::feature_row::AffinityKey;
use super::item_values::Band;
use super::number_groups::NumberGroup;
use super::pair_entries::PairEntries;
use crate::kernel::storage::StoredName;

/// The ranking reads the strong band of an item; a base without bands counts all its pairs there.
const RANKING_BAND: Band = Band::Strong;

#[derive(Debug, Clone, PartialEq, serde::Deserialize, serde::Serialize)]
pub struct AffinityEntry {
    pub item_key: String,
    pub affinity_value: f64,
    pub kind: AffinityKind,
    /// False when the value is not fed to the model; the views grey it.
    pub contributes: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GroupAffinityRanking {
    pub group_name: &'static str,
    pub entries: Vec<AffinityEntry>,
}

fn entry_of(item_key: String, measured: MeasuredTaste, contributes: bool) -> AffinityEntry {
    AffinityEntry {
        item_key,
        affinity_value: measured.affinity_value,
        kind: measured.kind,
        contributes,
    }
}

/// The strongest opinion first, equal ones by key; an item with too small a value is left out.
fn ranked_items<'media, Values: BandTasteSource>(
    entries: &PairEntries<'media>,
    values: &Values,
    maximum_score: f64,
) -> Vec<(AffinityKey<'media>, MeasuredTaste)> {
    let tastes = values.taste_of_band(RANKING_BAND);
    let liked_titles = values.liked_titles_of_item();
    let mut items: Vec<_> = entries
        .item_codes
        .iter()
        .filter_map(|(&key, &item_code)| {
            let item_code = usize::try_from(item_code).ok()?;
            let has_liked_title = *liked_titles.get(item_code)? > 0.0;
            let measured = measure_taste(*tastes.get(item_code)?, has_liked_title, maximum_score)?;
            Some((key, measured))
        })
        .collect();
    items.sort_by(|(first_key, first), (second_key, second)| {
        let strongest_first = second.affinity_value.abs().total_cmp(&first.affinity_value.abs());
        strongest_first.then_with(|| first_key.cmp(second_key))
    });
    items
}

#[must_use]
pub fn rank_group_affinities<Values: BandTasteSource>(
    group: &ContentGroup<'_, '_, Values>,
    maximum_score: f64,
    does_contribute: impl Fn(AffinityKey<'_>) -> bool,
) -> GroupAffinityRanking {
    GroupAffinityRanking {
        group_name: group.name.wire_name(),
        entries: ranked_items(group.entries, group.values, maximum_score)
            .into_iter()
            .map(|(key, measured)| entry_of(key.to_string(), measured, does_contribute(key)))
            .collect(),
    }
}

/// As a content group, with the bin of every entry named by its range; none when a bin has no label.
#[must_use]
pub fn rank_number_group_affinities<Values: BandTasteSource>(
    group: &NumberGroup,
    source: &BaseSource<'_, '_, Values>,
    maximum_score: f64,
    does_contribute: impl Fn(AffinityKey<'_>) -> bool,
) -> Option<GroupAffinityRanking> {
    let entries = ranked_items(source.entries, source.values, maximum_score)
        .into_iter()
        .map(|(key, measured)| {
            let range_label = group.range_label_of_bin(key)?.to_owned();
            Some(entry_of(range_label, measured, does_contribute(key)))
        })
        .collect::<Option<_>>()?;
    Some(GroupAffinityRanking {
        group_name: group.column.wire_name(),
        entries,
    })
}
