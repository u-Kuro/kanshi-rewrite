//! The expectations of the web `entry_refresh_write.test.ts`.
use rusqlite::Connection;
use serde_json::json;

use super::entry_refresh_fetch::RefreshedEntries;
use super::entry_refresh_write::write_entry_refresh;
use super::media_filter_test_support::{LIBRARY_USERNAME, Library, subject};
use crate::kernel::contracts::PercentScore;
use crate::slices::catalog::{AnsweredEpisode, MEDIA_ENTRY_TABLE, MediaId, MediaRefreshPatch};
use crate::slices::user_list::{MediaListStatus, USER_LIST_ENTRY_TABLE, UserListEntry, read_user_list};
use crate::test_support::ScratchDirectory;

const REFRESHED_MEDIA_ID: u32 = 1;
const REMOVED_MEDIA_ID: u32 = 2;
const UNKNOWN_MEDIA_ID: u32 = 3;
const STORED_POPULARITY: u32 = 100;
const REFRESHED_POPULARITY: u32 = 101;
const STORED_EPISODE: u32 = 4;
const LIST_SCORE: u8 = 70;

fn media_id(number: u32) -> MediaId {
    MediaId::new(number).unwrap()
}

fn list_entry(media_number: u32) -> UserListEntry {
    UserListEntry {
        media_id: media_id(media_number),
        list_status: MediaListStatus::Current,
        score: PercentScore::try_from(LIST_SCORE).unwrap(),
        progress: 0,
        progress_volumes: 0,
    }
}

fn patch(media_number: u32, previous_aired_episode: AnsweredEpisode) -> MediaRefreshPatch {
    MediaRefreshPatch {
        media_id: media_id(media_number),
        release_status: None,
        episodes: None,
        previous_aired_episode,
        chapters: None,
        volumes: None,
        weighted_score: None,
        popularity: REFRESHED_POPULARITY,
    }
}

fn answer(previous_aired_episode: AnsweredEpisode) -> RefreshedEntries {
    RefreshedEntries {
        patches: vec![
            patch(REFRESHED_MEDIA_ID, previous_aired_episode),
            patch(UNKNOWN_MEDIA_ID, previous_aired_episode),
        ],
        list_entries: vec![list_entry(REFRESHED_MEDIA_ID)],
        unlisted_media_ids: vec![media_id(REMOVED_MEDIA_ID)],
    }
}

/// Two stored media; only the one the answer removes is on the list.
fn stored_library(scratch: &ScratchDirectory) -> Connection {
    let stored = json!({ "popularity": STORED_POPULARITY, "previous_aired_episode": STORED_EPISODE });
    Library::new(
        scratch,
        vec![
            subject(REFRESHED_MEDIA_ID, stored),
            subject(REMOVED_MEDIA_ID, json!({})).on_list(MediaListStatus::Current, LIST_SCORE),
        ],
    )
    .into_connection()
}

/// Popularity and last aired episode, or nothing when the catalog does not hold the media.
fn stored_media(connection: &Connection, media_number: u32) -> Option<(u32, Option<u32>)> {
    let query = format!("SELECT popularity, previous_aired_episode FROM {MEDIA_ENTRY_TABLE} WHERE media_id = ?1");
    let mut statement = connection.prepare(&query).unwrap();
    let mut rows = statement
        .query_map([media_number], |row| Ok((row.get(0)?, row.get(1)?)))
        .unwrap();
    rows.next().map(Result::unwrap)
}

fn listed(connection: &mut Connection) -> Vec<UserListEntry> {
    read_user_list(connection).unwrap().entries
}

/// Writes the answer over a fresh library and checks the patched entry and the list that must result.
fn write_answer_and_expect(
    test_name: &str,
    signed_in_username: Option<&str>,
    is_list_written: bool,
    list_entries: &[UserListEntry],
) {
    let scratch = ScratchDirectory::new(test_name);
    let mut connection = stored_library(&scratch);
    let refreshed = answer(AnsweredEpisode::NotAsked);
    let written = write_entry_refresh(&mut connection, &refreshed, signed_in_username).unwrap();
    assert_eq!(written, is_list_written);
    assert_eq!(
        stored_media(&connection, REFRESHED_MEDIA_ID),
        Some((REFRESHED_POPULARITY, Some(STORED_EPISODE)))
    );
    assert_eq!(stored_media(&connection, UNKNOWN_MEDIA_ID), None);
    assert_eq!(listed(&mut connection), list_entries);
}

#[test]
fn patches_stored_entries_and_adds_and_removes_list_entries() {
    write_answer_and_expect(
        "refresh-write-own",
        Some(LIBRARY_USERNAME),
        true,
        &[list_entry(REFRESHED_MEDIA_ID)],
    );
}

#[test]
fn the_stored_list_stays_for_another_user_and_for_nobody() {
    let untouched = [list_entry(REMOVED_MEDIA_ID)];
    write_answer_and_expect("refresh-write-other", Some("someone-else"), false, &untouched);
    write_answer_and_expect("refresh-write-nobody", None, false, &untouched);
}

#[test]
fn an_answered_missing_episode_clears_the_stored_one() {
    let scratch = ScratchDirectory::new("refresh-write-episode");
    let mut connection = stored_library(&scratch);
    write_entry_refresh(&mut connection, &answer(AnsweredEpisode::Answered(None)), None).unwrap();
    assert_eq!(
        stored_media(&connection, REFRESHED_MEDIA_ID),
        Some((REFRESHED_POPULARITY, None))
    );
}

#[test]
fn a_failed_list_write_leaves_the_catalog_and_the_list_unchanged() {
    let scratch = ScratchDirectory::new("refresh-write-rollback");
    let mut connection = stored_library(&scratch);
    connection
        .execute_batch(&format!(
            "CREATE TEMP TRIGGER refused_entry BEFORE INSERT ON {USER_LIST_ENTRY_TABLE}
                BEGIN SELECT RAISE(ABORT, 'refused'); END"
        ))
        .unwrap();
    let refreshed = answer(AnsweredEpisode::Answered(None));
    assert!(write_entry_refresh(&mut connection, &refreshed, Some(LIBRARY_USERNAME)).is_err());
    assert_eq!(
        stored_media(&connection, REFRESHED_MEDIA_ID),
        Some((STORED_POPULARITY, Some(STORED_EPISODE)))
    );
    assert_eq!(listed(&mut connection), [list_entry(REMOVED_MEDIA_ID)]);
}
