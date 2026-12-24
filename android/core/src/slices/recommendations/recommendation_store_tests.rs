use super::build_recommendations::build_recommendations;
use super::build_recommendations_test_support::{StageRecorder, TasteFixture};
use super::general_fallback::{GeneralInput, build_general_recommendations};
use super::recommendation_store::{read_recommendations, read_title_items, replace_recommendations, stored_groups_of};
use crate::slices::catalog::MediaId;
use crate::test_support::{ScratchDirectory, open_scratch_store};

#[test]
fn replaces_the_whole_run_from_fixture_media_to_stored_records_or_changes_nothing() {
    let scratch = ScratchDirectory::new("recommendation-store");
    let mut connection = open_scratch_store(&scratch);
    let empty = read_recommendations(&connection).unwrap();
    assert!(empty.summary.is_none() && empty.entries.is_empty() && empty.rankings.is_empty());

    let fixture = TasteFixture::new();
    let build = build_recommendations(fixture.input(), &mut StageRecorder::default())
        .unwrap()
        .unwrap();
    replace_recommendations(&mut connection, &build).unwrap();
    let stored = read_recommendations(&connection).unwrap();
    assert_eq!(stored.entries, build.records);
    assert_eq!(stored.summary, Some(build.summary));
    let mut group_names: Vec<&str> = build.rankings.iter().map(|ranking| ranking.group_name).collect();
    group_names.sort_unstable();
    let stored_names: Vec<&str> = stored
        .rankings
        .iter()
        .map(|ranking| ranking.group_name.as_str())
        .collect();
    assert_eq!(stored_names, group_names);
    for ranking in &build.rankings {
        let kept = stored
            .rankings
            .iter()
            .find(|kept| kept.group_name == ranking.group_name);
        assert_eq!(kept.map(|kept| &kept.entries), Some(&ranking.entries));
    }
    let first = &build.title_items[0];
    assert_eq!(
        read_title_items(&connection, first.media_id).unwrap(),
        Some(stored_groups_of(first))
    );
    let absent = MediaId::new(9999).unwrap();
    assert_eq!(read_title_items(&connection, absent).unwrap(), None);

    let input = GeneralInput {
        pool: &fixture.pool,
        user_media: &[],
        user_scores: &[],
    };
    let mut general = build_general_recommendations(input, |_, _| {});
    replace_recommendations(&mut connection, &general).unwrap();
    general.records.push(general.records[0]);
    assert!(replace_recommendations(&mut connection, &general).is_err());
    general.records.pop();
    let kept = read_recommendations(&connection).unwrap();
    assert_eq!(kept.entries, general.records);
    assert_eq!(kept.summary, Some(general.summary));
    assert!(kept.rankings.is_empty());
    assert_eq!(read_title_items(&connection, first.media_id).unwrap(), None);
}
