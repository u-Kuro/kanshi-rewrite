//! The features of one row in the order of the layout, as `encoder_row.ts`.
use super::affinity_base::AffinityBase;
use super::affinity_formulas::{
    AffinityFormula, BaseStatistics, affinity_of_base, evaluate_formula, group_formula, overall_leaves,
};
use super::base_sources::BaseSource;
use super::encoder_items::{BandAffinitySource, ItemWeights, item_affinities, weights_of_base};
use super::encoder_layout::{EncoderLayout, ValueBlock};
use super::feature_row::{AffinityKey, FeatureRow, row_keys};
use super::math::cluster_keys::NumberCluster;
use super::math::value_statistics::{COMBINATION_STATISTICS, combine_values};
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFeatureGroup};

/// Everything a row is encoded with, built once per fit.
pub struct RowEncoder<'pool, 'media, Values> {
    layout: EncoderLayout<'media>,
    clusters: &'pool [NumberCluster],
    sources: Vec<BaseSource<'pool, 'media, Values>>,
    group_formulas: Vec<(AlgorithmFeatureGroup, AffinityFormula)>,
    overall_leaves: Vec<AffinityBase>,
}

/// A title without items has no value, except for relations: it really has 0 of each type.
fn empty_block_value(keys: &[AffinityKey<'_>], base: AffinityBase) -> f64 {
    if keys.is_empty() && base != AffinityBase::Field(AlgorithmFeature::Relations) {
        f64::NAN
    } else {
        0.0
    }
}

fn write_value_block(
    target: &mut [f64],
    block: &ValueBlock<'_>,
    keys: &[AffinityKey<'_>],
    weights: Option<ItemWeights<'_>>,
    empty_value: f64,
) {
    if let Some(columns) = target.get_mut(block.offset..block.offset + block.keys.len()) {
        columns.fill(empty_value);
    }
    for (position, &key) in keys.iter().enumerate() {
        if let Some(slot) = block.column_of(key).and_then(|column| target.get_mut(column)) {
            *slot = weights.map_or(1.0, |weights| weights.weight_at(position));
        }
    }
}

impl<'pool, 'media, Values: BandAffinitySource> RowEncoder<'pool, 'media, Values> {
    /// None unless there is one source per base of the layout, in base order.
    #[must_use]
    pub fn new(
        layout: EncoderLayout<'media>,
        clusters: &'pool [NumberCluster],
        sources: Vec<BaseSource<'pool, 'media, Values>>,
    ) -> Option<Self> {
        (sources.len() == layout.bases.len()).then(|| Self {
            layout,
            clusters,
            sources,
            group_formulas: AlgorithmFeatureGroup::ALL
                .into_iter()
                .map(|group| (group, group_formula(group)))
                .collect(),
            overall_leaves: overall_leaves(),
        })
    }

    #[must_use]
    pub const fn layout(&self) -> &EncoderLayout<'media> {
        &self.layout
    }

    #[must_use]
    pub const fn clusters(&self) -> &'pool [NumberCluster] {
        self.clusters
    }

    /// Writes the value columns of every base and returns the affinity of each one that stays.
    fn encode_bases(&self, row: &FeatureRow<'_>, target: &mut [f64]) -> Vec<BaseStatistics> {
        let keys_of_bases = row_keys(row, self.clusters);
        let layout = &self.layout;
        layout
            .bases
            .iter()
            .zip(&layout.blocks)
            .zip(&self.sources)
            .zip(&keys_of_bases)
            .filter(|(((base, _), _), _)| layout.contribution.feeds_base(**base))
            .map(|(((&base, block), source), keys)| {
                let weights = weights_of_base(row, base);
                if let Some(block) = block {
                    write_value_block(target, block, keys, weights, empty_block_value(keys, base));
                }
                // Each item's affinity depends only on its own weight, so the ones not fed are dropped afterwards.
                let items: Vec<f64> = item_affinities(source.entries, source.values, keys, weights)
                    .into_iter()
                    .zip(keys)
                    .filter(|&(_, &key)| layout.contribution.feeds(base, key))
                    .map(|(affinity, _)| affinity)
                    .collect();
                let statistics =
                    COMBINATION_STATISTICS.map(|statistic| combine_values(items.iter().copied(), statistic));
                (base, statistics)
            })
            .collect()
    }

    /// The affinity features: of the bases, of the groups that stay, then of everything together.
    fn affinity_features(&self, affinities: &[BaseStatistics]) -> Vec<f64> {
        let mut features = Vec::new();
        for (base, statistics) in affinities {
            let kept_count = if base.is_multi_value() { statistics.len() } else { 1 };
            features.extend(statistics.iter().take(kept_count));
        }
        let groups: Vec<(AlgorithmFeatureGroup, [f64; COMBINATION_STATISTICS.len()])> = self
            .group_formulas
            .iter()
            .map(|(group, formula)| {
                let statistics =
                    COMBINATION_STATISTICS.map(|statistic| evaluate_formula(formula, affinities, statistic));
                (*group, statistics)
            })
            .collect();
        for (_, statistics) in groups.iter().filter(|(group, _)| self.layout.groups.contains(group)) {
            features.extend(statistics);
        }
        features.extend(COMBINATION_STATISTICS.map(|statistic| {
            let of_groups = groups.iter().map(|(_, statistics)| statistic.value_in(statistics));
            let of_leaves = self
                .overall_leaves
                .iter()
                .map(|&leaf| affinity_of_base(leaf, affinities, statistic));
            combine_values(of_groups.chain(of_leaves), statistic)
        }));
        features
    }

    /// `target` has one slot per feature name of the layout.
    pub fn encode_row(&self, row: &FeatureRow<'_>, target: &mut [f64]) {
        debug_assert_eq!(target.len(), self.layout.feature_names.len());
        for (slot, &position) in target.iter_mut().zip(&self.layout.number_positions) {
            *slot = row.numbers.get(position).copied().unwrap_or(f64::NAN);
        }
        let affinities = self.encode_bases(row, target);
        let features = self.affinity_features(&affinities);
        for (slot, feature) in target.iter_mut().skip(self.layout.affinity_offset).zip(features) {
            *slot = feature;
        }
    }
}
