use std::collections::HashSet;

use super::affinity_base::AffinityBase;
use super::encoder_layout::{BaseVocabulary, EncoderLayout, build_layout, collect_vocabularies};
use super::encoder_test_support::{SCORE_BASE, score_clusters};
use super::feature_media_test_support::{base_media, row_of};
use super::feature_row::{AffinityKey, NUMBER_COLUMNS};
use super::value_contribution::ValueContribution;
use crate::kernel::storage::StoredName;
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFeatureGroup};

fn tiny_keys(base: AffinityBase) -> Vec<AffinityKey<'static>> {
    let text = AffinityKey::Text;
    match base {
        AffinityBase::Field(AlgorithmFeature::MediaType) => vec![text("MANGA"), text("ANIME")],
        AffinityBase::Field(AlgorithmFeature::Genres) => vec![text("x["), text("x<")],
        AffinityBase::Field(AlgorithmFeature::StudiosMain) => vec![text("Studio A")],
        SCORE_BASE => vec![
            AffinityKey::Cluster(10),
            AffinityKey::Cluster(2),
            AffinityKey::Cluster(1),
        ],
        _ => Vec::new(),
    }
}

fn tiny_layout(excluded_features: &[AlgorithmFeature]) -> EncoderLayout<'static> {
    let vocabularies = collect_vocabularies(&[], &score_clusters())
        .into_iter()
        .map(|vocabulary| BaseVocabulary {
            base: vocabulary.base,
            keys: tiny_keys(vocabulary.base).into_iter().collect(),
        })
        .collect();
    build_layout(vocabularies, ValueContribution::new(excluded_features, &[]))
}

#[test]
fn vocabularies_collect_each_key_of_each_base_once() {
    let media = base_media();
    let row = row_of(&media);
    let vocabularies = collect_vocabularies(&[row.clone(), row], &score_clusters());
    assert_eq!(vocabularies.len(), 12);
    let key_count = |base| {
        vocabularies
            .iter()
            .find(|vocabulary| vocabulary.base == base)
            .map(|vocabulary| vocabulary.keys.len())
    };
    assert_eq!(key_count(AffinityBase::Field(AlgorithmFeature::Genres)), Some(2));
    assert_eq!(key_count(SCORE_BASE), Some(1));
}

#[test]
fn number_columns_then_sorted_values_with_cleaned_unique_names() {
    let layout = tiny_layout(&[]);
    let numbers = NUMBER_COLUMNS.map(StoredName::wire_name);
    assert_eq!(layout.feature_names[..13], numbers);
    assert_eq!(
        layout.feature_names[13..layout.affinity_offset],
        [
            "media_type__ANIME",
            "media_type__MANGA",
            "genres__x_",
            "genres__x__",
            "weighted_score_density_cluster__1",
            "weighted_score_density_cluster__2",
            "weighted_score_density_cluster__10",
        ]
    );
    let score_block = layout.blocks.last().and_then(Option::as_ref).unwrap();
    assert_eq!(
        score_block.column_of(AffinityKey::Cluster(10)),
        Some(score_block.offset + 2)
    );
    assert_eq!(score_block.column_of(AffinityKey::Cluster(3)), None);
}

#[test]
fn affinities_of_bases_then_of_groups() {
    let layout = tiny_layout(&[]);
    let affinities = &layout.feature_names[layout.affinity_offset..];
    // 6 categories, 5 multi values times 3 statistics, 1 clustering, then (8 groups and overall) times 3.
    assert_eq!(layout.bases.len(), 12);
    assert_eq!(affinities.len(), 22 + 27);
    assert_eq!(affinities[0], "media_type_affinity");
    assert_eq!(affinities[6], "genres_mean_affinity");
    assert_eq!(affinities[21], "weighted_score_density_cluster_affinity");
    assert_eq!(affinities[22], "identity_mean_affinity");
    assert_eq!(affinities[48], "overall_max_affinity");
    let unique: HashSet<&String> = layout.feature_names.iter().collect();
    assert_eq!(unique.len(), layout.feature_names.len());
}

#[test]
fn excluded_features_get_no_column_and_a_group_leaves_with_its_last_base() {
    let layout = tiny_layout(&[
        AlgorithmFeature::WeightedScore,
        AlgorithmFeature::MediaType,
        AlgorithmFeature::Format,
    ]);
    assert_eq!(layout.number_positions, (1..13).collect::<Vec<_>>());
    assert!(layout.blocks.first().unwrap().is_none());
    assert!(layout.blocks.last().unwrap().is_none());
    assert!(!layout.groups.contains(&AlgorithmFeatureGroup::Identity));
    assert_eq!(layout.groups.len(), 7);
    assert_eq!(layout.contribution.excluded_features().len(), 3);
    assert!(
        !layout
            .feature_names
            .iter()
            .any(|name| name.starts_with("media_type") || name.starts_with("weighted_score"))
    );
}
