use serde_json::{Value, json};

use super::user_list_chunk_adapter::{
    COLLECTION_FIELD, HAS_NEXT_CHUNK_FIELD, LISTS_FIELD, UPDATED_AT_FIELD, USER_FIELD, UserListReport,
    adapt_user_list_chunk,
};
use super::user_list_chunk_fetch::{
    CHUNK_VARIABLE, FetchedUserList, MAXIMUM_ENTRIES_PER_CHUNK, MEDIA_TYPE_VARIABLE, PER_CHUNK_VARIABLE,
    UserListFailureReason, UserListFetchFailure, UserListRequest, fetch_user_list, user_list_query,
};
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::anilist_request::FailureKind;
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response, response};
use crate::kernel::contracts::NonEmptyText;

const UPDATED_AT: u64 = 1_700_000_321;
const ENTRIES_PER_CHUNK: u32 = 2;
const OUTAGE_STATUS: u16 = 503;
const UNAUTHORIZED_STATUS: u16 = 401;

fn entry(media_id: u32) -> Value {
    json!({ "media": { "id": media_id }, "progress": 3, "progressVolumes": null, "score": 85, "status": "CURRENT" })
}

fn list(is_custom_list: bool, entries: &[Value]) -> Value {
    json!({ "isCustomList": is_custom_list, "entries": entries })
}

fn chunk(has_next_chunk: bool, lists: &[Value], updated_at: u64) -> Value {
    json!({ "MediaListCollection": {
        "hasNextChunk": has_next_chunk, "lists": lists, "user": { "updatedAt": updated_at } } })
}

fn one_entry_chunk(has_next_chunk: bool, media_id: u32, updated_at: u64) -> Value {
    chunk(has_next_chunk, &[list(false, &[entry(media_id)])], updated_at)
}

fn media_ids(entries: &[crate::slices::user_list::UserListEntry]) -> Vec<u32> {
    entries.iter().map(|entry| entry.media_id.get()).collect()
}

/// Each request is answered with the next chunk; after the last one the server is down.
fn start_run(chunks: Vec<Value>) -> Run {
    Run::start(move |call_index, _| {
        Ok(chunks.get(call_index).map_or_else(
            || error_reply(OUTAGE_STATUS, "down"),
            |data| graphql_data_response(&[], data),
        ))
    })
}

fn fetch(run: &Run, entries_per_chunk: u32) -> Result<FetchedUserList, UserListFetchFailure> {
    fetch_as(run, entries_per_chunk, None)
}

fn fetch_as(
    run: &Run,
    entries_per_chunk: u32,
    access_token: Option<&str>,
) -> Result<FetchedUserList, UserListFetchFailure> {
    let document = user_list_query().unwrap();
    fetch_user_list(&UserListRequest {
        pipeline: &run.pipeline,
        document: &document,
        username: &NonEmptyText::try_from("tester".to_owned()).unwrap(),
        entries_per_chunk,
        access_token,
    })
}

#[test]
fn sends_the_signed_in_token_with_every_chunk() {
    const ACCESS_TOKEN: &str = "viewer_token";
    let run = start_run(vec![
        one_entry_chunk(false, 11, UPDATED_AT),
        one_entry_chunk(false, 12, UPDATED_AT),
    ]);
    fetch_as(&run, 1, Some(ACCESS_TOKEN)).unwrap();
    let sent = run.transport.sent.lock().unwrap();
    let sent_tokens: Vec<_> = sent.iter().map(|request| request.access_token.as_deref()).collect();
    assert_eq!(sent_tokens, [Some(ACCESS_TOKEN); 2]);
}

fn sent_variables(run: &Run) -> Vec<Value> {
    run.transport
        .sent
        .lock()
        .unwrap()
        .iter()
        .map(|request| serde_json::from_str::<Value>(&request.body_text).unwrap()["variables"].clone())
        .collect()
}

#[test]
fn skips_custom_lists_and_counts_what_it_drops() {
    let invalid_entries = [
        json!({ "media": { "id": 1 }, "progress": 0, "score": 0, "status": "ON_A_JOURNEY" }),
        json!({ "media": { "id": 1 }, "progress": 0, "score": 101, "status": "CURRENT" }),
        json!({ "media": null, "progress": 0, "score": 0, "status": "CURRENT" }),
        json!(UPDATED_AT),
    ];
    let mut entries = vec![entry(11), Value::Null];
    entries.extend(invalid_entries);
    entries.push(entry(12));
    let lists = [
        list(false, &entries),
        list(false, &[entry(12)]),
        list(true, &[entry(13)]),
        Value::Null,
        json!({ "entries": [] }),
    ];
    let adapted = adapt_user_list_chunk(&chunk(false, &lists, UPDATED_AT)).unwrap();
    assert_eq!(media_ids(&adapted.entries), [11, 12]);
    assert_eq!((adapted.has_next_chunk, adapted.user_updated_at), (false, UPDATED_AT));
    let expected_report = UserListReport {
        null_entry_count: 1,
        invalid_entry_count: 4,
        repeated_media_id_count: 1,
        invalid_list_count: 2,
    };
    assert_eq!(adapted.report, expected_report);
}

#[test]
fn names_the_field_that_makes_a_chunk_unreadable() {
    let with = |field: &str, value: Value| {
        let mut data = chunk(false, &[], UPDATED_AT);
        data[COLLECTION_FIELD][field] = value;
        data
    };
    for (data, field) in [
        (Value::Null, COLLECTION_FIELD),
        (json!({ "MediaListCollection": null }), COLLECTION_FIELD),
        (with(HAS_NEXT_CHUNK_FIELD, json!("no")), HAS_NEXT_CHUNK_FIELD),
        (with(LISTS_FIELD, Value::Null), LISTS_FIELD),
        (with(USER_FIELD, Value::Null), USER_FIELD),
        (with(USER_FIELD, json!({ "updatedAt": -1 })), UPDATED_AT_FIELD),
        (with(USER_FIELD, json!({ "updatedAt": "later" })), UPDATED_AT_FIELD),
    ] {
        assert_eq!(adapt_user_list_chunk(&data).unwrap_err(), field, "{data}");
    }
}

#[test]
fn reads_anime_then_manga_chunk_by_chunk_and_keeps_the_first_updated_time() {
    let run = start_run(vec![
        one_entry_chunk(true, 1, UPDATED_AT),
        one_entry_chunk(false, 2, UPDATED_AT + 1),
        one_entry_chunk(false, 3, UPDATED_AT + 1),
    ]);
    let fetched = fetch(&run, ENTRIES_PER_CHUNK).unwrap();
    assert_eq!(media_ids(&fetched.entries), [1, 2, 3]);
    assert_eq!(
        (fetched.chunk_count, fetched.user_updated_at, fetched.degraded),
        (3, UPDATED_AT, false)
    );
    let asked: Vec<_> = sent_variables(&run)
        .iter()
        .map(|variables| {
            (
                variables[MEDIA_TYPE_VARIABLE].clone(),
                variables[CHUNK_VARIABLE].clone(),
                variables[PER_CHUNK_VARIABLE].clone(),
            )
        })
        .collect();
    let expected =
        |media_type: MediaType, chunk_number: u32| (json!(media_type), json!(chunk_number), json!(ENTRIES_PER_CHUNK));
    assert_eq!(
        asked,
        [
            expected(MediaType::Anime, 1),
            expected(MediaType::Anime, 2),
            expected(MediaType::Manga, 1)
        ]
    );
}

#[test]
fn lowers_the_chunk_size_and_stores_an_entry_that_moved_between_chunks_once() {
    let run = start_run(vec![
        one_entry_chunk(true, 1, UPDATED_AT),
        one_entry_chunk(false, 1, UPDATED_AT),
        chunk(false, &[], UPDATED_AT),
    ]);
    let fetched = fetch(&run, MAXIMUM_ENTRIES_PER_CHUNK + 1).unwrap();
    assert_eq!(media_ids(&fetched.entries), [1]);
    assert_eq!(fetched.report.repeated_media_id_count, 1);
    assert_eq!(
        sent_variables(&run)[0][PER_CHUNK_VARIABLE],
        json!(MAXIMUM_ENTRIES_PER_CHUNK)
    );
}

#[test]
fn keeps_the_messages_of_a_partial_answer() {
    let body = json!({ "data": chunk(false, &[], UPDATED_AT), "errors": [{ "message": "partly" }] }).to_string();
    let run = Run::start(move |_, _| Ok(response(200, &[], &body)));
    assert_eq!(
        fetch(&run, ENTRIES_PER_CHUNK).unwrap().error_messages,
        ["partly", "partly"]
    );
}

#[test]
fn names_the_media_type_and_chunk_where_it_stopped() {
    for (chunks, media_type, chunk_number, chunks_read_count) in [
        (vec![one_entry_chunk(true, 1, UPDATED_AT)], MediaType::Anime, 2, 1),
        (vec![one_entry_chunk(false, 1, UPDATED_AT)], MediaType::Manga, 1, 0),
    ] {
        let failure = fetch(&start_run(chunks), ENTRIES_PER_CHUNK).unwrap_err();
        assert_eq!(
            failure.reason,
            UserListFailureReason::Request(FailureKind::OutageRetriesExhausted)
        );
        assert_eq!(
            (failure.media_type, failure.chunk_number, failure.chunks_read_count),
            (media_type, chunk_number, chunks_read_count)
        );
    }
    let failure = fetch(&start_run(vec![json!({})]), ENTRIES_PER_CHUNK).unwrap_err();
    assert_eq!(failure.reason, UserListFailureReason::UnusableChunk(COLLECTION_FIELD));
}

#[test]
fn reads_public_entries_when_the_token_is_refused() {
    const REFUSED_TOKEN: &str = "refused_token";
    let run = Run::start(|call_index, _| {
        Ok(if call_index == 0 {
            error_reply(UNAUTHORIZED_STATUS, "Invalid token")
        } else {
            graphql_data_response(&[], &one_entry_chunk(false, 11, UPDATED_AT))
        })
    });
    let fetched = fetch_as(&run, 1, Some(REFUSED_TOKEN)).unwrap();
    assert!(fetched.is_token_refused);
    let sent = run.transport.sent.lock().unwrap();
    let sent_tokens: Vec<_> = sent.iter().map(|request| request.access_token.as_deref()).collect();
    assert_eq!(sent_tokens, [Some(REFUSED_TOKEN), None, None]);
}
