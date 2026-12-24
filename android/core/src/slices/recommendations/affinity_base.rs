//! What an affinity is counted over: a category, a multi value or one clustering of a number column.
use super::feature_row::{CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS};
use super::math::cluster_keys::{ClusterMethod, NumberCluster, cluster_name};
use crate::kernel::storage::StoredName;
use crate::slices::algorithm_filter::AlgorithmFeature;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AffinityBase {
    Field(AlgorithmFeature),
    Cluster {
        column: AlgorithmFeature,
        method: ClusterMethod,
    },
}

impl AffinityBase {
    /// The feature that takes this base out of the model when the user excludes it.
    #[must_use]
    pub const fn source_feature(self) -> AlgorithmFeature {
        match self {
            Self::Field(feature) => feature,
            Self::Cluster { column, .. } => column,
        }
    }

    #[must_use]
    pub fn is_multi_value(self) -> bool {
        matches!(self, Self::Field(feature) if MULTI_VALUE_COLUMNS.contains(&feature))
    }

    #[must_use]
    pub fn name(self) -> String {
        match self {
            Self::Field(feature) => feature.wire_name().to_owned(),
            Self::Cluster { column, method } => cluster_name(column.wire_name(), method),
        }
    }
}

/// The bases in the order of `row_keys`: the categories, the multi values, then the clusterings of the pool.
#[must_use]
pub fn affinity_bases(clusters: &[NumberCluster]) -> Vec<AffinityBase> {
    let fields = CATEGORICAL_COLUMNS
        .into_iter()
        .chain(MULTI_VALUE_COLUMNS)
        .map(AffinityBase::Field);
    let clusterings = clusters.iter().filter_map(|cluster| {
        NUMBER_COLUMNS
            .get(cluster.column_index)
            .map(|&column| AffinityBase::Cluster {
                column,
                method: cluster.method,
            })
    });
    fields.chain(clusterings).collect()
}
