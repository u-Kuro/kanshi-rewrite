use super::affinity_base::AffinityBase;
use super::encoder_items::{ItemWeights, band_of_item, item_affinities, weights_of_base};
use super::encoder_test_support::FixedAffinities;
use super::feature_media_test_support::{base_media, row_of};
use super::feature_row::AffinityKey;
use super::item_values::Band;
use super::pair_entries::{PairEntries, PairEntriesBuilder};
use crate::slices::algorithm_filter::AlgorithmFeature;

const MECHA: AffinityKey<'static> = AffinityKey::Text("Mecha");
const SPACE: AffinityKey<'static> = AffinityKey::Text("Space");

/// One row of Mecha at rank 50 and Space at rank 60, so those are the medians.
fn tag_entries(is_banded: bool) -> PairEntries<'static> {
    let mut builder = PairEntriesBuilder::new(is_banded);
    builder.add_row_pairs(0, &[MECHA, SPACE], &[50, 60]);
    builder.finish()
}

#[test]
fn only_tags_and_relations_have_weights() {
    let media = base_media();
    let row = row_of(&media);
    let weights = |feature| weights_of_base(&row, AffinityBase::Field(feature));
    assert_eq!(weights(AlgorithmFeature::Tags), Some(ItemWeights::TagRanks(&[90, 47])));
    assert_eq!(
        weights(AlgorithmFeature::Relations),
        Some(ItemWeights::RelationEdges(&[2, 1]))
    );
    assert_eq!(weights(AlgorithmFeature::Genres), None);
    assert_eq!(weights(AlgorithmFeature::Format), None);
}

#[test]
fn an_item_is_strong_only_above_its_median_rank() {
    let banded = tag_entries(true);
    let band = |item_code, rank: u8| band_of_item(&banded, item_code, Some(ItemWeights::TagRanks(&[rank])), 0);
    assert_eq!(band(0, 90), Band::Strong);
    assert_eq!(band(0, 47), Band::Weak);
    assert_eq!(band(1, 60), Band::Weak);
    let unbanded = tag_entries(false);
    let low_rank = Some(ItemWeights::TagRanks(&[1]));
    assert_eq!(band_of_item(&unbanded, 0, low_rank, 0), Band::Strong);
    assert_eq!(band_of_item(&banded, 0, None, 0), Band::Strong);
}

#[test]
fn each_item_is_read_in_its_band_and_an_unseen_item_has_none() {
    let values = FixedAffinities {
        strong: vec![0.9, 0.8],
        weak: vec![0.1, 0.2],
    };
    let found = item_affinities(
        &tag_entries(true),
        &values,
        &[MECHA, SPACE, AffinityKey::Text("Unseen")],
        Some(ItemWeights::TagRanks(&[90, 47, 10])),
    );
    assert_eq!(found[..2], [0.9, 0.2]);
    assert!(found[2].is_nan());
}
