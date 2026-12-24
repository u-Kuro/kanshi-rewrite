use rusqlite::Connection;
use serde_json::{Value, json};

use super::user_list_chunk_fetch::{USER_NAME_VARIABLE, UserListRequest, user_list_query};
use super::user_update_check::{UserUpdateCheck, check_user_update, user_updated_at_query};
use super::{
    MediaListStatus, StoredUserList, UserListEntry, UserListRefreshError, UserListState, create_user_list_tables,
    read_user_list, refresh_user_list, replace_user_list,
};
use crate::kernel::anilist_request::FailureKind;
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::contracts::{NonEmptyText, PercentScore};
use crate::kernel::storage::run_write_transaction;
use crate::slices::catalog::MediaId;

const STORED_UPDATED_AT: u64 = 100;
const NEWER_UPDATED_AT: u64 = 200;
const OUTAGE_STATUS: u16 = 503;

fn username() -> NonEmptyText {
    NonEmptyText::try_from("tester".to_owned()).unwrap()
}

fn stored_entry(media_id: u32) -> UserListEntry {
    UserListEntry {
        media_id: MediaId::try_from(media_id).unwrap(),
        list_status: MediaListStatus::Current,
        score: PercentScore::try_from(0).unwrap(),
        progress: 0,
        progress_volumes: 0,
    }
}

fn earlier_list() -> (Connection, StoredUserList) {
    let mut connection = Connection::open_in_memory().unwrap();
    run_write_transaction(&mut connection, create_user_list_tables).unwrap();
    let state = UserListState {
        username: username(),
        user_updated_at: STORED_UPDATED_AT,
    };
    replace_user_list(&mut connection, &state, &[stored_entry(3)]).unwrap();
    let stored = read_user_list(&mut connection).unwrap();
    (connection, stored)
}

fn start_run(answers: Vec<Value>) -> Run {
    Run::start(move |call_index, _| {
        Ok(answers.get(call_index).map_or_else(
            || error_reply(OUTAGE_STATUS, "down"),
            |data| graphql_data_response(&[], data),
        ))
    })
}

fn last_chunk(media_id: u32) -> Value {
    let entry = json!({ "media": { "id": media_id }, "progress": 0, "score": 0, "status": "CURRENT" });
    json!({ "MediaListCollection": {
        "hasNextChunk": false,
        "lists": [{ "isCustomList": false, "entries": [entry] }],
        "user": { "updatedAt": NEWER_UPDATED_AT } } })
}

fn refresh(run: &Run, connection: &mut Connection) -> Result<(), UserListRefreshError> {
    let (document, username) = (user_list_query().unwrap(), username());
    let request = UserListRequest {
        pipeline: &run.pipeline,
        document: &document,
        username: &username,
        entries_per_chunk: 1,
        access_token: None,
    };
    refresh_user_list(&request, || connection).map(|_| ())
}

#[test]
fn replaces_the_list_and_its_state_after_both_lists_were_read() {
    let (mut connection, _) = earlier_list();
    refresh(&start_run(vec![last_chunk(1), last_chunk(2)]), &mut connection).unwrap();
    let stored = read_user_list(&mut connection).unwrap();
    assert_eq!(stored.state.unwrap().user_updated_at, NEWER_UPDATED_AT);
    assert_eq!(stored.entries, [stored_entry(1), stored_entry(2)]);
}

#[test]
fn keeps_the_stored_list_when_a_read_or_the_write_fails() {
    // The last case answers one media id in both lists, which the store refuses.
    for answers in [
        vec![],
        vec![last_chunk(1)],
        vec![last_chunk(1), json!({})],
        vec![last_chunk(1), last_chunk(1)],
    ] {
        let (mut connection, earlier) = earlier_list();
        let failed = refresh(&start_run(answers), &mut connection);
        assert!(failed.is_err());
        assert_eq!(read_user_list(&mut connection).unwrap(), earlier);
    }
}

fn check(run: &Run) -> UserUpdateCheck {
    let document = user_updated_at_query().unwrap();
    check_user_update(&run.pipeline, &document, &username(), STORED_UPDATED_AT)
}

#[test]
fn reports_what_the_update_check_found() {
    for (answers, expected) in [
        (
            vec![json!({ "User": { "updatedAt": NEWER_UPDATED_AT } })],
            UserUpdateCheck::Changed(NEWER_UPDATED_AT),
        ),
        (
            vec![json!({ "User": { "updatedAt": STORED_UPDATED_AT } })],
            UserUpdateCheck::Unchanged,
        ),
        (vec![json!({ "User": null })], UserUpdateCheck::UserMissing),
        (
            vec![],
            UserUpdateCheck::RequestFailed(FailureKind::OutageRetriesExhausted),
        ),
        (vec![json!({})], UserUpdateCheck::UnreadableAnswer),
        (
            vec![json!({ "User": { "updatedAt": "yesterday" } })],
            UserUpdateCheck::UnreadableAnswer,
        ),
    ] {
        assert_eq!(check(&start_run(answers)), expected);
    }
}

#[test]
fn asks_for_the_given_user_without_a_token() {
    let run = start_run(vec![json!({ "User": null })]);
    check(&run);
    let sent = run.transport.sent.lock().unwrap();
    let body: Value = serde_json::from_str(&sent[0].body_text).unwrap();
    assert_eq!(body["variables"], json!({ USER_NAME_VARIABLE: username().as_str() }));
    assert_eq!(sent[0].access_token, None);
}
