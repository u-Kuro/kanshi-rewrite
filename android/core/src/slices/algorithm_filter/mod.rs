//! The model features and values the user leaves out of training.
mod algorithm_feature;
mod algorithm_filter_record;
mod algorithm_filter_store;
mod algorithm_filter_tables;

#[cfg(test)]
mod algorithm_filter_tests;

pub use algorithm_feature::{
    AlgorithmFeature, AlgorithmFeatureGroup, IncludedState, MULTI_VALUE_FEATURES, SINGLE_VALUE_FEATURES,
    included_features, included_state_of, ungrouped_features,
};
pub use algorithm_filter_record::AlgorithmFilterRecord;
pub use algorithm_filter_store::{
    ValueChoice, excluded_features_of, read_algorithm_filter_records, read_excluded_algorithm_features,
    replace_algorithm_filter_records, set_algorithm_features_excluded, set_algorithm_value_choice,
};
pub use algorithm_filter_tables::create_algorithm_filter_tables;
