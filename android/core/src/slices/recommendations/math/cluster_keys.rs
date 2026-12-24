//! The two ways of clustering a numeric column, and the cluster a value falls in, as `cluster_keys.ts`.
use super::jenks_breaks::{JENKS_DEFAULT_TARGET, JenksError, contiguous_log_count_jenks_breaks};
use super::kdi_valley_breaks::{ValleyBreakError, ValleyBreakOptions, kdi_valley_breaks};
use super::numeric_array_math::count_as_u32;

const CLUSTER_NAME_SUFFIX: &str = "cluster";
pub const CLUSTER_NAME_SEPARATOR: &str = "_";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClusterMethod {
    /// Cuts at the valleys of the density.
    Density,
    /// Cuts where the frequency level of the values changes.
    Degree,
}

pub const CLUSTER_METHODS: [ClusterMethod; 2] = [ClusterMethod::Density, ClusterMethod::Degree];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClusterFitError {
    Density(ValleyBreakError),
    Degree(JenksError),
}

impl ClusterMethod {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Density => "density",
            Self::Degree => "degree",
        }
    }

    /// # Errors
    /// The values cannot be cut by this method.
    pub fn fit_cuts(self, values: &[f64]) -> Result<Vec<f64>, ClusterFitError> {
        match self {
            Self::Density => kdi_valley_breaks(values, ValleyBreakOptions::default()).map_err(ClusterFitError::Density),
            Self::Degree => {
                contiguous_log_count_jenks_breaks(values, JENKS_DEFAULT_TARGET).map_err(ClusterFitError::Degree)
            }
        }
    }

    /// Whether the value lies above the cut: a value on a cut is above it for density, below it for degree.
    #[must_use]
    pub fn is_above(self, value: f64, cut: f64) -> bool {
        match self {
            Self::Density => cut <= value,
            Self::Degree => cut < value,
        }
    }
}

#[must_use]
pub fn cluster_name(column_name: &str, method: ClusterMethod) -> String {
    [column_name, method.name(), CLUSTER_NAME_SUFFIX].join(CLUSTER_NAME_SEPARATOR)
}

#[derive(Debug, Clone)]
pub struct NumberCluster {
    pub column_index: usize,
    /// Ascending.
    pub cuts: Vec<f64>,
    pub method: ClusterMethod,
}

/// The position of the column's value among each cluster's cuts; none for an unknown value.
#[must_use]
pub fn cluster_keys(clusters: &[NumberCluster], value_of_column: impl Fn(usize) -> f64) -> Vec<Option<u32>> {
    clusters
        .iter()
        .map(|cluster| {
            let value = value_of_column(cluster.column_index);
            (!value.is_nan())
                .then(|| count_as_u32(cluster.cuts.partition_point(|&cut| cluster.method.is_above(value, cut))))
        })
        .collect()
}
