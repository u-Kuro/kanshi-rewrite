use super::affinity_kind::AffinityKind;
use super::affinity_ranking::{AffinityEntry, rank_group_affinities, rank_number_group_affinities};
use super::base_sources::BaseSource;
use super::encoder_contents::{ContentGroup, ContentGroupName};
use super::encoder_test_support::{
    HIGH_TASTE, LOW_TASTE, MAXIMUM_SCORE, NEUTRAL_TASTE, SCORE_BASE, entries_of, entries_of_keys, tastes,
};
use super::feature_row::AffinityKey;
use super::number_groups::NumberGroup;
use crate::slices::algorithm_filter::AlgorithmFeature;

const MIDDLE_TASTE: f64 = 0.7;

fn entry(item_key: &str, kind: AffinityKind, affinity_value: f64) -> AffinityEntry {
    AffinityEntry {
        item_key: item_key.to_owned(),
        affinity_value,
        kind,
        contributes: true,
    }
}

fn score_group(range_labels: &[&str]) -> NumberGroup {
    NumberGroup {
        column: AlgorithmFeature::WeightedScore,
        cluster_base: SCORE_BASE,
        range_labels: range_labels.iter().map(|&label| label.to_owned()).collect(),
    }
}

#[test]
fn ranks_by_strength_then_key_and_leaves_a_neutral_item_out() {
    let entries = entries_of(&["Drama", "Comedy", "Neutral", "Action"], None);
    let values = tastes(
        &[LOW_TASTE, MIDDLE_TASTE, NEUTRAL_TASTE, HIGH_TASTE],
        &[],
        &[0.0, 0.0, 1.0, 1.0],
    );
    let group = ContentGroup {
        name: ContentGroupName::Genres,
        entries: &entries,
        values: &values,
    };
    let ranking = rank_group_affinities(&group, MAXIMUM_SCORE, |_| true);
    assert_eq!(ranking.group_name, "genres");
    assert_eq!(
        ranking.entries,
        [
            entry("Action", AffinityKind::Favorite, 8.0),
            entry("Drama", AffinityKind::Disliked, -8.0),
            entry("Comedy", AffinityKind::Other, 4.0),
        ]
    );
}

#[test]
fn names_each_bin_of_a_number_group_by_its_range_and_reads_the_strong_band() {
    let keys = [AffinityKey::Cluster(0), AffinityKey::Cluster(1)];
    let entries = entries_of_keys(&keys, None);
    let values = tastes(&[LOW_TASTE, HIGH_TASTE], &[HIGH_TASTE, LOW_TASTE], &[0.0, 0.0]);
    let source = BaseSource {
        entries: &entries,
        values: &values,
    };
    let ranking = rank_number_group_affinities(&score_group(&["low", "high"]), &source, MAXIMUM_SCORE, |_| true);
    let ranking = ranking.expect("every bin has a label");
    assert_eq!(ranking.group_name, "weighted_score");
    assert_eq!(
        ranking.entries,
        [
            entry("low", AffinityKind::Disliked, -8.0),
            entry("high", AffinityKind::Other, 8.0),
        ]
    );
    assert_eq!(
        rank_number_group_affinities(&score_group(&["low"]), &source, MAXIMUM_SCORE, |_| true),
        None
    );
}
