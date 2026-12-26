//! Which feature stands where, as `encoder_layout.ts`.
use std::collections::{BTreeSet, HashSet};

use super::affinity_base::{AffinityBase, affinity_bases};
use super::affinity_formulas::{group_formula, is_formula_excluded};
use super::feature_row::{AffinityKey, FeatureRow, NUMBER_COLUMNS, row_keys};
use super::math::cluster_keys::{CLUSTER_NAME_SEPARATOR, NumberCluster};
use super::math::value_statistics::COMBINATION_STATISTICS;
use super::value_contribution::ValueContribution;
use crate::kernel::storage::StoredName;
use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFeatureGroup};

const FEATURE_NAME_SEPARATOR: &str = CLUSTER_NAME_SEPARATOR;
const AFFINITY_NAME_SUFFIX: &str = "affinity";
const OVERALL_GROUP_NAME: &str = "overall";
/// `XGBoost` rejects these in feature names; kept so both apps name features alike.
const UNSAFE_NAME_CHARACTERS: [char; 3] = ['[', ']', '<'];
/// The multi values that get an affinity but no column per value.
const FEATURES_WITHOUT_VALUE_COLUMNS: [AlgorithmFeature; 2] =
    [AlgorithmFeature::StudiosMain, AlgorithmFeature::StudiosCredited];

/// The keys that the titles have for one affinity base; the set order is the column order.
#[derive(Debug)]
pub struct BaseVocabulary<'media> {
    pub base: AffinityBase,
    pub keys: BTreeSet<AffinityKey<'media>>,
}

/// The value columns of one base: where they start among the feature names and the key of each, sorted.
#[derive(Debug, Clone)]
pub struct ValueBlock<'media> {
    pub offset: usize,
    pub keys: Vec<AffinityKey<'media>>,
}

impl ValueBlock<'_> {
    #[must_use]
    pub fn column_of(&self, key: AffinityKey<'_>) -> Option<usize> {
        let found = self.keys.binary_search_by(|own| own.cmp(&key));
        found.ok().map(|position| self.offset + position)
    }
}

#[derive(Debug, Clone)]
pub struct EncoderLayout<'media> {
    pub bases: Vec<AffinityBase>,
    /// The block of each base; none for a base without value columns.
    pub blocks: Vec<Option<ValueBlock<'media>>>,
    pub feature_names: Vec<String>,
    /// Where the affinity features start among the feature names.
    pub affinity_offset: usize,
    pub contribution: ValueContribution,
    /// Where the number columns that stay stand in the numbers of a row.
    pub number_positions: Vec<usize>,
    /// The groups that stay, in feature order; the overall one always follows them.
    pub groups: Vec<AlgorithmFeatureGroup>,
}

#[must_use]
pub fn collect_vocabularies<'media>(
    rows: &[FeatureRow<'media>],
    clusters: &[NumberCluster],
) -> Vec<BaseVocabulary<'media>> {
    let mut vocabularies: Vec<BaseVocabulary<'media>> = affinity_bases(clusters)
        .into_iter()
        .map(|base| BaseVocabulary {
            base,
            keys: BTreeSet::new(),
        })
        .collect();
    for row in rows {
        for (vocabulary, keys) in vocabularies.iter_mut().zip(row_keys(row, clusters)) {
            vocabulary.keys.extend(keys);
        }
    }
    vocabularies
}

fn affinity_name(owner_parts: &[&str]) -> String {
    [owner_parts, &[AFFINITY_NAME_SUFFIX]]
        .concat()
        .join(FEATURE_NAME_SEPARATOR)
}

/// The mean, minimum and maximum affinity names of a multi value base or of a group.
fn statistic_affinity_names(owner_name: &str) -> impl Iterator<Item = String> {
    COMBINATION_STATISTICS
        .into_iter()
        .map(move |statistic| affinity_name(&[owner_name, statistic.name()]))
}

/// Replaces what is rejected and keeps the names unique by appending the separator until a name is new.
fn clean_feature_names(names: Vec<String>) -> Vec<String> {
    let mut seen_names = HashSet::new();
    names
        .into_iter()
        .map(|name| {
            let mut clean_name = name.replace(UNSAFE_NAME_CHARACTERS, FEATURE_NAME_SEPARATOR);
            while !seen_names.insert(clean_name.clone()) {
                clean_name.push_str(FEATURE_NAME_SEPARATOR);
            }
            clean_name
        })
        .collect()
}

/// Lays out the features: the number columns, a value block per base, then the affinities of the bases, then
/// those of the groups. What is excluded gets no column.
#[must_use]
pub fn build_layout<'media>(
    vocabularies: Vec<BaseVocabulary<'media>>,
    contribution: ValueContribution,
) -> EncoderLayout<'media> {
    let excluded_features = contribution.excluded_features();
    let is_included = |feature: AlgorithmFeature| !excluded_features.contains(&feature);
    let (number_positions, mut names): (Vec<usize>, Vec<String>) = NUMBER_COLUMNS
        .into_iter()
        .enumerate()
        .filter(|&(_, column)| is_included(column))
        .map(|(position, column)| (position, column.wire_name().to_owned()))
        .unzip();
    let value_name_separator = [FEATURE_NAME_SEPARATOR; 2].concat();
    let mut bases = Vec::with_capacity(vocabularies.len());
    let mut blocks = Vec::with_capacity(vocabularies.len());
    for BaseVocabulary { base, keys } in vocabularies {
        bases.push(base);
        let feature = base.source_feature();
        if !is_included(feature) || FEATURES_WITHOUT_VALUE_COLUMNS.contains(&feature) {
            blocks.push(None);
            continue;
        }
        let offset = names.len();
        let base_name = base.name();
        let fed_keys: Vec<AffinityKey<'media>> =
            keys.into_iter().filter(|&key| contribution.feeds(base, key)).collect();
        names.extend(
            fed_keys
                .iter()
                .map(|key| [base_name.as_str(), &key.to_string()].join(&value_name_separator)),
        );
        blocks.push(Some(ValueBlock { offset, keys: fed_keys }));
    }
    let affinity_offset = names.len();
    for base in bases.iter().filter(|base| is_included(base.source_feature())) {
        if base.is_multi_value() {
            names.extend(statistic_affinity_names(&base.name()));
        } else {
            names.push(affinity_name(&[&base.name()]));
        }
    }
    let groups: Vec<AlgorithmFeatureGroup> = AlgorithmFeatureGroup::ALL
        .into_iter()
        .filter(|&group| !is_formula_excluded(&group_formula(group), excluded_features))
        .collect();
    for group_name in groups.iter().map(|group| group.name()).chain([OVERALL_GROUP_NAME]) {
        names.extend(statistic_affinity_names(group_name));
    }
    EncoderLayout {
        bases,
        blocks,
        feature_names: clean_feature_names(names),
        affinity_offset,
        contribution,
        number_positions,
        groups,
    }
}
