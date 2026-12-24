//! Which affinities each group combines, as `AFFINITY_GROUPS` of `feature_encoder_constants.ts`.
use super::affinity_base::AffinityBase;
use super::feature_row::NUMBER_COLUMNS;
use super::math::cluster_keys::CLUSTER_METHODS;
use super::math::value_statistics::{COMBINATION_STATISTICS, CombinationStatistic, combine_values};
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFeatureGroup};

/// One base, or a list combined by mean, minimum and maximum.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AffinityFormula {
    Base(AffinityBase),
    Combined(Vec<AffinityFormula>),
}

/// A number column stands for both of its clusterings, every other feature for itself.
fn member_formula(feature: AlgorithmFeature) -> AffinityFormula {
    if !NUMBER_COLUMNS.contains(&feature) {
        return AffinityFormula::Base(AffinityBase::Field(feature));
    }
    let clusterings = CLUSTER_METHODS.map(|method| {
        AffinityFormula::Base(AffinityBase::Cluster {
            column: feature,
            method,
        })
    });
    AffinityFormula::Combined(clusterings.into())
}

fn combined_members(features: &[AlgorithmFeature]) -> AffinityFormula {
    AffinityFormula::Combined(features.iter().copied().map(member_formula).collect())
}

#[must_use]
pub fn group_formula(group: AlgorithmFeatureGroup) -> AffinityFormula {
    use AlgorithmFeature as Feature;
    match group {
        // Chapters and volumes are one length together; the duration goes straight into the overall affinity.
        AlgorithmFeatureGroup::Length => AffinityFormula::Combined(vec![
            member_formula(Feature::Episodes),
            combined_members(&[Feature::Chapters, Feature::Volumes]),
        ]),
        _ => combined_members(group.members()),
    }
}

/// A formula leaves the model only when every base it combines has left.
#[must_use]
pub fn is_formula_excluded(formula: &AffinityFormula, excluded_features: &[AlgorithmFeature]) -> bool {
    match formula {
        AffinityFormula::Base(base) => excluded_features.contains(&base.source_feature()),
        AffinityFormula::Combined(members) => members
            .iter()
            .all(|member| is_formula_excluded(member, excluded_features)),
    }
}

/// The bases without a group of their own go straight into the overall affinity.
const OVERALL_FEATURES: [AlgorithmFeature; 9] = [
    AlgorithmFeature::ReleaseStatus,
    AlgorithmFeature::Season,
    AlgorithmFeature::Country,
    AlgorithmFeature::Relations,
    AlgorithmFeature::Duration,
    AlgorithmFeature::Popularity,
    AlgorithmFeature::WeightedScore,
    AlgorithmFeature::FavouritesRate,
    AlgorithmFeature::SeasonYear,
];

/// The mean, minimum and maximum affinity of one base.
pub type BaseStatistics = (AffinityBase, [f64; COMBINATION_STATISTICS.len()]);

/// The two clusterings of a number are two leaves here, not combined first.
#[must_use]
pub fn overall_leaves() -> Vec<AffinityBase> {
    OVERALL_FEATURES
        .into_iter()
        .flat_map(|feature| match member_formula(feature) {
            AffinityFormula::Base(base) => vec![base],
            AffinityFormula::Combined(members) => members
                .into_iter()
                .filter_map(|member| match member {
                    AffinityFormula::Base(base) => Some(base),
                    AffinityFormula::Combined(_) => None,
                })
                .collect(),
        })
        .collect()
}

/// NaN for a base without affinity, such as a clustering the pool does not have.
#[must_use]
pub fn affinity_of_base(base: AffinityBase, affinities: &[BaseStatistics], statistic: CombinationStatistic) -> f64 {
    affinities
        .iter()
        .find(|(own, _)| *own == base)
        .map_or(f64::NAN, |(_, statistics)| statistic.value_in(statistics))
}

/// One statistic of a formula: a base gives its own, a list combines its members by the statistic.
#[must_use]
pub fn evaluate_formula(
    formula: &AffinityFormula,
    affinities: &[BaseStatistics],
    statistic: CombinationStatistic,
) -> f64 {
    match formula {
        AffinityFormula::Base(base) => affinity_of_base(*base, affinities, statistic),
        AffinityFormula::Combined(members) => combine_values(
            members
                .iter()
                .map(|member| evaluate_formula(member, affinities, statistic)),
            statistic,
        ),
    }
}
