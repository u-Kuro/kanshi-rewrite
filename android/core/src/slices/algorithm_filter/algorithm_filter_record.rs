use serde::{Deserialize, Serialize};

use super::algorithm_feature::AlgorithmFeature;
use crate::kernel::contracts::{ContractViolation, NonEmptyText};

const VALUES_WITHOUT_NAMES: ContractViolation =
    ContractViolation("only a feature with named values can include or exclude values");

/// The choices for one feature, as the web's backup holds them: switched off whole, or narrowed to and/or without
/// some of its values. A feature without a record is fed whole.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedFilterRecord")]
pub struct AlgorithmFilterRecord {
    pub feature_name: AlgorithmFeature,
    pub is_excluded: bool,
    pub included_values: Vec<NonEmptyText>,
    pub excluded_values: Vec<NonEmptyText>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct UncheckedFilterRecord {
    pub feature_name: AlgorithmFeature,
    pub is_excluded: bool,
    pub included_values: Vec<NonEmptyText>,
    pub excluded_values: Vec<NonEmptyText>,
}

impl TryFrom<UncheckedFilterRecord> for AlgorithmFilterRecord {
    type Error = ContractViolation;

    fn try_from(unchecked: UncheckedFilterRecord) -> Result<Self, Self::Error> {
        let UncheckedFilterRecord {
            feature_name,
            is_excluded,
            included_values,
            excluded_values,
        } = unchecked;
        let names_values = !included_values.is_empty() || !excluded_values.is_empty();
        if names_values && !feature_name.has_named_values() {
            return Err(VALUES_WITHOUT_NAMES);
        }
        Ok(Self {
            feature_name,
            is_excluded,
            included_values,
            excluded_values,
        })
    }
}

impl AlgorithmFilterRecord {
    /// A record that names no values: the feature switched off whole, or the starting point of its value choices.
    #[must_use]
    pub const fn whole(feature_name: AlgorithmFeature, is_excluded: bool) -> Self {
        Self {
            feature_name,
            is_excluded,
            included_values: Vec::new(),
            excluded_values: Vec::new(),
        }
    }

    #[must_use]
    pub const fn filters_nothing(&self) -> bool {
        !self.is_excluded && self.included_values.is_empty() && self.excluded_values.is_empty()
    }
}
