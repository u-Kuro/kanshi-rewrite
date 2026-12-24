use rusqlite::Connection;

use super::*;
use crate::kernel::media_list_choices::{SetCondition, SwitchCondition};
use crate::test_support::{ScratchDirectory, open_scratch_store};

fn set_record(field: CustomDislikeField, strength: DislikeStrength) -> CustomDislikeRecord {
    CustomDislikeRecord::new(field, strength, DislikeCondition::Set(SetCondition::default())).unwrap()
}

fn with_store(test_name: &str, check: impl FnOnce(&Connection)) {
    let scratch = ScratchDirectory::new(test_name);
    check(&open_scratch_store(&scratch));
}

fn stored(connection: &Connection) -> Vec<CustomDislikeRecord> {
    read_custom_dislikes(connection).unwrap()
}

fn save(connection: &Connection, record: &CustomDislikeRecord) {
    save_custom_dislike(connection, record).unwrap();
}

#[test]
fn starts_as_an_empty_set() {
    with_store("dislikes-empty", |connection| assert_eq!(stored(connection), []));
}

#[test]
fn reads_back_what_was_saved_in_field_name_order() {
    with_store("dislikes-order", |connection| {
        let tags = set_record(CustomDislikeField::Tags, DislikeStrength::Strong);
        let genres = set_record(CustomDislikeField::Genres, DislikeStrength::Mild);
        save(connection, &tags);
        save(connection, &genres);
        assert_eq!(stored(connection), [genres, tags]);
    });
}

#[test]
fn replaces_the_record_of_the_same_field() {
    with_store("dislikes-replace", |connection| {
        save(
            connection,
            &set_record(CustomDislikeField::Tags, DislikeStrength::Strong),
        );
        let mild = set_record(CustomDislikeField::Tags, DislikeStrength::Mild);
        save(connection, &mild);
        assert_eq!(stored(connection), [mild]);
    });
}

#[test]
fn removes_one_field_and_ignores_a_field_that_was_never_saved() {
    with_store("dislikes-remove", |connection| {
        let genres = set_record(CustomDislikeField::Genres, DislikeStrength::Mild);
        save(connection, &genres);
        save(
            connection,
            &set_record(CustomDislikeField::Tags, DislikeStrength::Strong),
        );
        remove_custom_dislike(connection, CustomDislikeField::Tags).unwrap();
        remove_custom_dislike(connection, CustomDislikeField::Season).unwrap();
        assert_eq!(stored(connection), [genres]);
    });
}

#[test]
fn a_field_takes_only_its_own_kind_of_condition() {
    let switch = DislikeCondition::Switch(SwitchCondition::default());
    assert!(CustomDislikeRecord::new(CustomDislikeField::Genres, DislikeStrength::Mild, switch.clone()).is_none());
    assert!(CustomDislikeRecord::new(CustomDislikeField::Licensed, DislikeStrength::Mild, switch).is_some());
}

#[test]
fn one_corrupt_record_rejects_the_whole_read() {
    with_store("dislikes-corrupt", |connection| {
        save(
            connection,
            &set_record(CustomDislikeField::Genres, DislikeStrength::Mild),
        );
        let corrupt = r#"UPDATE custom_dislike_record SET condition = '{"condition_kind":"switch","state":"yes"}'"#;
        connection.execute_batch(corrupt).unwrap();
        assert!(read_custom_dislikes(connection).is_err());
    });
}
