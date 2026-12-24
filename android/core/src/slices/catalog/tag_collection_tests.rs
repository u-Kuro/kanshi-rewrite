use rusqlite::Connection;
use serde_json::json;

use super::tag_collection::{
    TAG_COLLECTION_AGE_MILLISECONDS, TagCollection, UNKNOWN_TAG_RETRY_MILLISECONDS, fetch_due_tag_collection,
    tag_collection_query,
};
use super::{create_catalog_tables, read_tag_collection, write_tag_collection};
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::storage::run_write_transaction;

const FIRST_TIME: u64 = 1_000;
const KNOWN_TAG: &str = "Known";
const UNKNOWN_TAG: &str = "Unknown";

fn open_catalog() -> Connection {
    let mut connection = Connection::open_in_memory().unwrap();
    run_write_transaction(&mut connection, create_catalog_tables).unwrap();
    connection
}

/// The first request is answered with one tag; `later_reply` answers the ones after it.
fn start_run(later_answer: Option<serde_json::Value>) -> Run {
    let first = json!({ "MediaTagCollection": [{ "name": KNOWN_TAG, "description": null }] });
    Run::start(move |call_index, _| {
        let data = if call_index == 0 {
            Some(&first)
        } else {
            later_answer.as_ref()
        };
        Ok(data.map_or_else(|| error_reply(400, "refused"), |data| graphql_data_response(&[], data)))
    })
}

fn refresh(run: &Run, connection: &Connection, shown_tag_names: &[&str], now_milliseconds: u64) -> TagCollection {
    let stored = read_tag_collection(connection).unwrap();
    let document = tag_collection_query().unwrap();
    let fetched = fetch_due_tag_collection(
        &run.pipeline,
        &document,
        stored.as_ref(),
        shown_tag_names,
        now_milliseconds,
    );
    if let Some(collection) = &fetched {
        write_tag_collection(connection, collection).unwrap();
    }
    read_tag_collection(connection).unwrap().unwrap()
}

fn request_count(run: &Run) -> usize {
    run.transport.sent.lock().unwrap().len()
}

#[test]
fn fetches_once_without_a_token_and_stores_the_copy() {
    let (run, connection) = (start_run(None), open_catalog());
    let fetched = refresh(&run, &connection, &[], FIRST_TIME);
    assert_eq!(fetched.descriptions.get(KNOWN_TAG).map(String::as_str), Some(""));
    assert_eq!(refresh(&run, &connection, &[KNOWN_TAG], FIRST_TIME), fetched);
    assert_eq!(request_count(&run), 1);
    assert_eq!(run.transport.sent.lock().unwrap()[0].access_token, None);
}

#[test]
fn keeps_an_old_copy_when_the_answer_fails_or_is_empty() {
    for later_answer in [None, Some(json!({ "MediaTagCollection": [] }))] {
        let (run, connection) = (start_run(later_answer), open_catalog());
        refresh(&run, &connection, &[], FIRST_TIME);
        let kept = refresh(&run, &connection, &[], FIRST_TIME + TAG_COLLECTION_AGE_MILLISECONDS);
        assert_eq!(kept.fetched_at, FIRST_TIME);
        assert_eq!(request_count(&run), 2);
    }
}

#[test]
fn asks_for_an_unknown_shown_tag_only_after_the_retry_wait() {
    let (run, connection) = (start_run(None), open_catalog());
    refresh(&run, &connection, &[], FIRST_TIME);
    refresh(&run, &connection, &[UNKNOWN_TAG], FIRST_TIME);
    assert_eq!(request_count(&run), 1);
    refresh(
        &run,
        &connection,
        &[UNKNOWN_TAG],
        FIRST_TIME + UNKNOWN_TAG_RETRY_MILLISECONDS,
    );
    assert_eq!(request_count(&run), 2);
}

#[test]
fn a_damaged_copy_reads_as_absent() {
    let (run, connection) = (start_run(None), open_catalog());
    refresh(&run, &connection, &[], FIRST_TIME);
    connection
        .execute("UPDATE tag_collection SET descriptions = '{\"Known\": 1}'", [])
        .unwrap();
    assert_eq!(read_tag_collection(&connection).unwrap(), None);
}
