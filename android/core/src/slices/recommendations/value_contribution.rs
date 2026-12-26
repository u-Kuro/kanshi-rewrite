//! Which values the model is fed, as `value_contribution.ts`.
use super::affinity_base::AffinityBase;
use super::feature_row::AffinityKey;
use crate::kernel::contracts::NonEmptyText;
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFilterRecord};

/// What the algorithm filter takes out of the model. A value is not fed when its whole feature left the model, when
/// it is excluded, or when its feature is narrowed to other values.
#[derive(Debug, Clone, Default)]
pub struct ValueContribution {
    excluded_features: Vec<AlgorithmFeature>,
    value_choices: Vec<AlgorithmFilterRecord>,
}

impl ValueContribution {
    #[must_use]
    pub fn new(excluded_features: &[AlgorithmFeature], value_choices: &[AlgorithmFilterRecord]) -> Self {
        Self {
            excluded_features: excluded_features.to_vec(),
            value_choices: value_choices.to_vec(),
        }
    }

    #[must_use]
    pub fn excluded_features(&self) -> &[AlgorithmFeature] {
        &self.excluded_features
    }

    #[must_use]
    pub fn feeds_base(&self, base: AffinityBase) -> bool {
        !self.excluded_features.contains(&base.source_feature())
    }

    /// The clusterings of the number columns have no named values, so only their whole column leaves.
    #[must_use]
    pub fn feeds(&self, base: AffinityBase, key: AffinityKey<'_>) -> bool {
        if !self.feeds_base(base) {
            return false;
        }
        let (AffinityBase::Field(feature), AffinityKey::Text(value)) = (base, key) else {
            return true;
        };
        self.value_choices
            .iter()
            .find(|choices| choices.feature_name == feature)
            .is_none_or(|choices| {
                let is_named = |values: &[NonEmptyText]| values.iter().any(|own| own.as_str() == value);
                let is_within_narrowing = choices.included_values.is_empty() || is_named(&choices.included_values);
                is_within_narrowing && !is_named(&choices.excluded_values)
            })
    }
}
