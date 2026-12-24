//! The ranked group of each number column, as `number_groups.ts`.
use super::affinity_base::AffinityBase;
use super::feature_row::{AffinityKey, NUMBER_COLUMNS};
use super::math::cluster_keys::{CLUSTER_METHODS, NumberCluster};
use super::number_range_labels::number_range_labels;
use crate::slices::algorithm_filter::AlgorithmFeature;

const WHOLE_NUMBER_DECIMAL_PLACES: u8 = 0;
const SCORE_DECIMAL_PLACES: u8 = 1;
const RATE_DECIMAL_PLACES: u8 = 2;

/// The bins of the chosen clustering of a number column, with the label of every bin by its position.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NumberGroup {
    pub column: AlgorithmFeature,
    pub cluster_base: AffinityBase,
    pub range_labels: Vec<String>,
}

impl NumberGroup {
    #[must_use]
    pub fn range_label_of_bin(&self, key: AffinityKey<'_>) -> Option<&str> {
        match key {
            AffinityKey::Cluster(position) => {
                let position = usize::try_from(position).ok()?;
                self.range_labels.get(position).map(String::as_str)
            }
            AffinityKey::Text(_) => None,
        }
    }
}

const fn label_decimal_places(column: AlgorithmFeature) -> u8 {
    match column {
        AlgorithmFeature::WeightedScore => SCORE_DECIMAL_PLACES,
        AlgorithmFeature::FavouritesRate => RATE_DECIMAL_PLACES,
        _ => WHOLE_NUMBER_DECIMAL_PLACES,
    }
}

/// The density clustering ranks a column, the degree one only when the density one has no cut; none when
/// neither has one, because one bin has nothing to rank.
fn ranked_cluster_of_column(column_index: usize, clusters: &[NumberCluster]) -> Option<&NumberCluster> {
    CLUSTER_METHODS.into_iter().find_map(|method| {
        clusters.iter().find(|cluster| {
            cluster.column_index == column_index && cluster.method == method && !cluster.cuts.is_empty()
        })
    })
}

/// One group per number column that has a clustering with a cut, in column order.
#[must_use]
pub fn build_number_groups(clusters: &[NumberCluster]) -> Vec<NumberGroup> {
    NUMBER_COLUMNS
        .into_iter()
        .enumerate()
        .filter_map(|(column_index, column)| {
            let cluster = ranked_cluster_of_column(column_index, clusters)?;
            Some(NumberGroup {
                column,
                cluster_base: AffinityBase::Cluster {
                    column,
                    method: cluster.method,
                },
                range_labels: number_range_labels(&cluster.cuts, label_decimal_places(column)),
            })
        })
        .collect()
}
