//! What the encoder reads of the items of one affinity base, as `encoder_items.ts`.
use super::affinity_base::AffinityBase;
use super::feature_row::{AffinityKey, FeatureRow};
use super::item_values::{Band, ItemValues};
use super::pair_entries::PairEntries;
use crate::slices::algorithm_filter::AlgorithmFeature;

/// Per item code, its affinity in one band.
pub trait BandAffinitySource {
    fn affinity_of_band(&self, band: Band) -> &[f64];
}

impl BandAffinitySource for ItemValues<'_, '_> {
    fn affinity_of_band(&self, band: Band) -> &[f64] {
        ItemValues::affinity_of_band(self, band)
    }
}

/// The weights of the items of a base in a row; the items of every other base weigh 1.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ItemWeights<'row> {
    TagRanks(&'row [u8]),
    RelationEdges(&'row [u32]),
}

impl ItemWeights<'_> {
    /// NaN past the last item.
    #[must_use]
    pub fn weight_at(self, position: usize) -> f64 {
        let weight = match self {
            Self::TagRanks(ranks) => ranks.get(position).copied().map(f64::from),
            Self::RelationEdges(edges) => edges.get(position).copied().map(f64::from),
        };
        weight.unwrap_or(f64::NAN)
    }
}

#[must_use]
pub fn weights_of_base<'row>(row: &'row FeatureRow<'_>, base: AffinityBase) -> Option<ItemWeights<'row>> {
    match base {
        AffinityBase::Field(AlgorithmFeature::Tags) => Some(ItemWeights::TagRanks(&row.tag_weights)),
        AffinityBase::Field(AlgorithmFeature::Relations) => Some(ItemWeights::RelationEdges(&row.relation_weights)),
        _ => None,
    }
}

/// The band of the item at a position of a title: strong above the median rank of the item; an item without
/// bands or ranks is always strong.
#[must_use]
pub fn band_of_item(
    entries: &PairEntries<'_>,
    item_code: usize,
    weights: Option<ItemWeights<'_>>,
    position: usize,
) -> Band {
    let median_rank = entries
        .banding
        .as_ref()
        .and_then(|banding| banding.median_rank_of_item_code.get(item_code));
    match (median_rank, weights) {
        (Some(&median_rank), Some(weights)) if weights.weight_at(position) <= median_rank => Band::Weak,
        _ => Band::Strong,
    }
}

/// The affinity of each item of a title in one base, in the band of the item; NaN for an item the pool never saw.
#[must_use]
pub fn item_affinities<'media>(
    entries: &PairEntries<'media>,
    values: &impl BandAffinitySource,
    keys: &[AffinityKey<'media>],
    weights: Option<ItemWeights<'_>>,
) -> Vec<f64> {
    keys.iter()
        .enumerate()
        .map(|(position, key)| {
            entries
                .item_codes
                .get(key)
                .and_then(|&item_code| {
                    let item_code = usize::try_from(item_code).ok()?;
                    let band = band_of_item(entries, item_code, weights, position);
                    values.affinity_of_band(band).get(item_code).copied()
                })
                .unwrap_or(f64::NAN)
        })
        .collect()
}
