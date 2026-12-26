use super::affinity_base::AffinityBase;
use super::affinity_formulas::{AffinityFormula, evaluate_formula};
use super::base_sources::BaseSource;
use super::encoder_layout::{EncoderLayout, build_layout, collect_vocabularies};
use super::encoder_row::RowEncoder;
use super::encoder_test_support::{FixedAffinities, SCORE_BASE, score_clusters};
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, row_of};
use super::feature_row::{FeatureRow, row_keys};
use super::math::cluster_keys::NumberCluster;
use super::math::value_statistics::CombinationStatistic;
use super::pair_entries::{PairEntries, PairEntriesBuilder};
use super::value_contribution::ValueContribution;
use crate::slices::algorithm_filter::AlgorithmFeature;

const EVERY_AFFINITY: f64 = 0.5;

/// Every item of the row is known to the pool and has the same affinity.
fn pool_of<'media>(
    row: &FeatureRow<'media>,
    clusters: &[NumberCluster],
) -> Vec<(PairEntries<'media>, FixedAffinities)> {
    row_keys(row, clusters)
        .into_iter()
        .map(|keys| {
            let mut builder = PairEntriesBuilder::new(false);
            builder.add_row_pairs(0, &keys, &vec![0; keys.len()]);
            let affinities = vec![EVERY_AFFINITY; keys.len()];
            let values = FixedAffinities {
                strong: affinities.clone(),
                weak: affinities,
            };
            (builder.finish(), values)
        })
        .collect()
}

fn encoded(layout: &EncoderLayout<'_>, row: &FeatureRow<'_>, pool_row: &FeatureRow<'_>) -> Vec<f64> {
    let clusters = score_clusters();
    let pool = pool_of(pool_row, &clusters);
    let sources = pool
        .iter()
        .map(|(entries, values)| BaseSource { entries, values })
        .collect();
    let encoder = RowEncoder::new(layout.clone(), &clusters, sources).unwrap();
    let mut target = vec![-1.0; layout.feature_names.len()];
    encoder.encode_row(row, &mut target);
    target
}

fn bare_media() -> FeatureMedia {
    FeatureMedia {
        genres: Vec::new(),
        relation_types: Vec::new(),
        ..base_media()
    }
}

fn layout_of<'media>(row: &FeatureRow<'media>) -> EncoderLayout<'media> {
    build_layout(
        collect_vocabularies(std::slice::from_ref(row), &score_clusters()),
        ValueContribution::default(),
    )
}

fn block_values(layout: &EncoderLayout<'_>, features: &[f64], base: AffinityBase) -> Vec<f64> {
    let position = layout.bases.iter().position(|&own| own == base).unwrap();
    let block = layout.blocks[position].as_ref().unwrap();
    features[block.offset..block.offset + block.keys.len()].to_vec()
}

#[test]
fn numbers_first_then_one_per_item_except_tag_ranks_and_relation_counts() {
    let media = base_media();
    let row = row_of(&media);
    let layout = layout_of(&row);
    let features = encoded(&layout, &row, &row);
    assert_eq!(features[0].to_bits(), row.numbers[0].to_bits());
    let block = |feature| block_values(&layout, &features, AffinityBase::Field(feature));
    assert_eq!(block(AlgorithmFeature::Genres), [1.0, 1.0]);
    assert_eq!(block(AlgorithmFeature::Tags), [90.0, 47.0]);
    assert_eq!(block(AlgorithmFeature::Relations), [2.0, 1.0]);
}

#[test]
fn a_title_without_genres_has_none_but_counts_no_relation() {
    let (media, bare) = (base_media(), bare_media());
    let (row, bare_row) = (row_of(&media), row_of(&bare));
    let layout = layout_of(&row);
    let features = encoded(&layout, &bare_row, &row);
    let block = |feature| block_values(&layout, &features, AffinityBase::Field(feature));
    assert!(block(AlgorithmFeature::Genres).iter().all(|value| value.is_nan()));
    assert_eq!(block(AlgorithmFeature::Relations), [0.0, 0.0]);
}

#[test]
fn equal_affinities_carry_through_and_a_group_without_clusterings_has_none() {
    let media = base_media();
    let row = row_of(&media);
    let layout = layout_of(&row);
    let features = encoded(&layout, &row, &row);
    let named = |name: &str| {
        let position = layout.feature_names.iter().position(|own| own == name).unwrap();
        features[position]
    };
    for name in [
        "format_affinity",
        "genres_min_affinity",
        "identity_max_affinity",
        "overall_mean_affinity",
    ] {
        assert!((named(name) - EVERY_AFFINITY).abs() < 1e-12, "{name}");
    }
    assert!(named("relations_breadth_mean_affinity").is_nan());
}

#[test]
fn a_source_is_needed_for_every_base() {
    let media = base_media();
    let layout = layout_of(&row_of(&media));
    let clusters = score_clusters();
    assert!(RowEncoder::<FixedAffinities>::new(layout, &clusters, Vec::new()).is_none());
}

#[test]
fn a_nested_formula_is_combined_level_by_level_and_skips_unknown_bases() {
    let format = AffinityBase::Field(AlgorithmFeature::Format);
    let season = AffinityBase::Field(AlgorithmFeature::Season);
    let affinities = [(format, [0.2; 3]), (season, [0.6; 3])];
    let formula = AffinityFormula::Combined(vec![
        AffinityFormula::Base(format),
        AffinityFormula::Combined(vec![AffinityFormula::Base(season), AffinityFormula::Base(SCORE_BASE)]),
    ]);
    let of = |statistic| evaluate_formula(&formula, &affinities, statistic);
    assert!((of(CombinationStatistic::Mean) - 0.4).abs() < 1e-12);
    assert!((of(CombinationStatistic::Maximum) - 0.6).abs() < 1e-12);
    assert!(
        evaluate_formula(
            &AffinityFormula::Base(SCORE_BASE),
            &affinities,
            CombinationStatistic::Mean
        )
        .is_nan()
    );
}
