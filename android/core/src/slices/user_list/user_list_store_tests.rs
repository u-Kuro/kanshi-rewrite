use rusqlite::Connection;

use super::*;
use crate::kernel::contracts::{NonEmptyText, PercentScore};
use crate::slices::catalog::MediaId;
use crate::test_support::{ScratchDirectory, open_scratch_store};

fn entry(media_number: u32, list_status: MediaListStatus) -> UserListEntry {
    UserListEntry {
        media_id: MediaId::new(media_number).unwrap(),
        list_status,
        score: PercentScore::try_from(70).unwrap(),
        progress: 3,
        progress_volumes: 0,
    }
}

fn state() -> UserListState {
    UserListState {
        username: NonEmptyText::try_from("viewer".to_owned()).unwrap(),
        user_updated_at: 1_700_000_000,
    }
}

fn with_store(test_name: &str, check: impl FnOnce(&mut Connection)) {
    let scratch = ScratchDirectory::new(test_name);
    check(&mut open_scratch_store(&scratch));
}

fn replace(connection: &mut Connection, entries: &[UserListEntry]) {
    replace_user_list(connection, &state(), entries).unwrap();
}

fn stored_entries(connection: &mut Connection) -> Vec<UserListEntry> {
    read_user_list(connection).unwrap().entries
}

#[test]
fn a_store_without_a_list_has_no_state_and_no_entries() {
    with_store("list-empty", |connection| {
        assert_eq!(read_user_list(connection).unwrap(), StoredUserList::default());
    });
}

#[test]
fn stores_the_state_and_reads_the_entries_in_media_id_order() {
    with_store("list-order", |connection| {
        let first = entry(1, MediaListStatus::Current);
        let second = entry(2, MediaListStatus::Planning);
        replace(connection, &[second, first]);
        let expected = StoredUserList {
            state: Some(state()),
            entries: vec![first, second],
        };
        assert_eq!(read_user_list(connection).unwrap(), expected);
    });
}

#[test]
fn replaces_the_whole_list() {
    with_store("list-replace", |connection| {
        replace(connection, &[entry(1, MediaListStatus::Current)]);
        let kept = entry(2, MediaListStatus::Dropped);
        replace(connection, &[kept]);
        assert_eq!(stored_entries(connection), [kept]);
    });
}

#[test]
fn a_media_id_twice_changes_nothing() {
    with_store("list-duplicate", |connection| {
        let old = entry(1, MediaListStatus::Current);
        replace(connection, &[old]);
        let twice = entry(2, MediaListStatus::Paused);
        assert!(replace_user_list(connection, &state(), &[twice, twice]).is_err());
        assert_eq!(stored_entries(connection), [old]);
    });
}

#[test]
fn writes_one_entry_over_its_media_and_keeps_the_others() {
    with_store("list-put", |connection| {
        let other = entry(2, MediaListStatus::Planning);
        replace(connection, &[entry(1, MediaListStatus::Current), other]);
        let saved = entry(1, MediaListStatus::Completed);
        assert!(put_user_list_entry(connection, &saved).unwrap());
        assert_eq!(stored_entries(connection), [saved, other]);
    });
}

#[test]
fn writes_no_entry_while_no_list_is_stored() {
    with_store("list-none", |connection| {
        let saved = entry(1, MediaListStatus::Repeating);
        assert!(!put_user_list_entry(connection, &saved).unwrap());
        assert_eq!(stored_entries(connection), []);
    });
}
