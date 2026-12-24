use std::collections::BTreeSet;

use rusqlite::Connection;

use super::*;
use crate::test_support::{ScratchDirectory, open_scratch_store};

const OFFERED_FEATURE_COUNT: usize = 24;
const CONTENT_FEATURES: [AlgorithmFeature; 2] = [AlgorithmFeature::Genres, AlgorithmFeature::Tags];

fn distinct_names(features: &[AlgorithmFeature]) -> BTreeSet<&'static str> {
    features
        .iter()
        .map(|feature| AlgorithmFeature::WIRE_NAMES[*feature as usize])
        .collect()
}

fn with_store(test_name: &str, check: impl FnOnce(&mut Connection)) {
    let scratch = ScratchDirectory::new(test_name);
    check(&mut open_scratch_store(&scratch));
}

fn set(connection: &mut Connection, features: &[AlgorithmFeature], is_excluded: bool) {
    set_algorithm_features_excluded(connection, features, is_excluded).unwrap();
}

fn excluded(connection: &Connection) -> Vec<AlgorithmFeature> {
    read_excluded_algorithm_features(connection).unwrap()
}

#[test]
fn offers_each_name_once_without_the_replaced_origin_columns() {
    assert_eq!(distinct_names(AlgorithmFeature::ALL).len(), OFFERED_FEATURE_COUNT);
    assert_eq!(AlgorithmFeature::ALL.len(), OFFERED_FEATURE_COUNT);
    assert!(
        !AlgorithmFeature::WIRE_NAMES
            .iter()
            .any(|name| name.starts_with("origin_"))
    );
}

#[test]
fn groups_and_the_rest_list_every_feature_exactly_once() {
    let mut listed: Vec<_> = AlgorithmFeatureGroup::ALL
        .iter()
        .flat_map(|group| group.members().iter().copied())
        .collect();
    listed.extend(ungrouped_features());
    assert_eq!(listed.len(), OFFERED_FEATURE_COUNT);
    assert_eq!(distinct_names(&listed), distinct_names(AlgorithmFeature::ALL));
}

#[test]
fn leaves_out_only_the_excluded_features() {
    assert_eq!(included_features(&[]), AlgorithmFeature::ALL);
    let included = included_features(&CONTENT_FEATURES);
    assert_eq!(included.len(), OFFERED_FEATURE_COUNT - CONTENT_FEATURES.len());
    assert!(!included.iter().any(|feature| CONTENT_FEATURES.contains(feature)));
}

#[test]
fn tells_whether_all_none_or_some_are_included() {
    assert_eq!(included_state_of(&CONTENT_FEATURES, &[]), IncludedState::All);
    let tags = [AlgorithmFeature::Tags];
    assert_eq!(included_state_of(&CONTENT_FEATURES, &tags), IncludedState::Mixed);
    assert_eq!(
        included_state_of(&CONTENT_FEATURES, &CONTENT_FEATURES),
        IncludedState::None
    );
}

#[test]
fn reads_each_excluded_feature_once_in_name_order() {
    with_store("filter-order", |connection| {
        assert_eq!(excluded(connection), []);
        let named = [AlgorithmFeature::Tags, AlgorithmFeature::Genres, AlgorithmFeature::Tags];
        set(connection, &named, true);
        assert_eq!(excluded(connection), CONTENT_FEATURES);
    });
}

#[test]
fn includes_a_feature_again_and_ignores_one_never_excluded() {
    with_store("filter-include", |connection| {
        set(connection, &CONTENT_FEATURES, true);
        set(connection, &[AlgorithmFeature::Tags, AlgorithmFeature::Season], false);
        assert_eq!(excluded(connection), [AlgorithmFeature::Genres]);
    });
}

#[test]
fn excludes_and_includes_a_whole_group() {
    with_store("filter-group", |connection| {
        let members = AlgorithmFeatureGroup::Length.members();
        set(connection, members, true);
        assert_eq!(included_state_of(members, &excluded(connection)), IncludedState::None);
        set(connection, members, false);
        assert_eq!(excluded(connection), []);
    });
}
