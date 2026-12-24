use serde::{Deserialize, Serialize};

use super::algorithm_feature::AlgorithmFeature;

/// One excluded feature, as the web's backup holds it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AlgorithmFilterRecord {
    pub feature_name: AlgorithmFeature,
}
