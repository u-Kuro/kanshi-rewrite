//! The expectations of the web `entry_refresh_fetch.test.ts`.
use serde_json::{Value, json};

use super::entry_refresh_fetch::{EntryRefreshFailure, RefreshedEntries, entry_refresh_query, fetch_entry_refresh};
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::locking::lock_ignoring_poison;
use crate::slices::catalog::{AnsweredEpisode, MediaId};
use crate::slices::user_list::MediaListStatus;

const LISTED_MEDIA_ID: u32 = 11;
const UNLISTED_MEDIA_ID: u32 = 12;
const ACCESS_TOKEN: &str = "token";

type Refresh = Result<RefreshedEntries, EntryRefreshFailure>;

fn fixture(sign_in_state: &str) -> Value {
    let answers: Value = serde_json::from_str(include_str!(
        "../../../../../contracts/anilist/fixtures/entry_refresh.handwritten.json"
    ))
    .unwrap();
    answers[sign_in_state].clone()
}

fn refresh_with(run: &Run, access_token: Option<&str>) -> Refresh {
    let document = entry_refresh_query().unwrap();
    fetch_entry_refresh(
        &run.pipeline,
        &document,
        &[LISTED_MEDIA_ID, UNLISTED_MEDIA_ID],
        access_token,
    )
}

/// The answer and the variables and token that were sent.
fn refresh_answered(data: Value, access_token: Option<&str>) -> (Refresh, Value, Option<String>) {
    let run = Run::start(move |_, _| Ok(graphql_data_response(&[], &data)));
    let result = refresh_with(&run, access_token);
    let sent = lock_ignoring_poison(&run.transport.sent);
    let body: Value = serde_json::from_str(&sent[0].body_text).unwrap();
    (result, body["variables"].clone(), sent[0].access_token.clone())
}

fn numbers<'ids>(media_ids: impl IntoIterator<Item = &'ids MediaId>) -> Vec<u32> {
    media_ids.into_iter().map(|media_id| media_id.get()).collect()
}

#[test]
fn reads_patches_and_list_entries_and_names_the_unlisted_media() {
    let (result, variables, sent_token) = refresh_answered(fixture("signed_in"), Some(ACCESS_TOKEN));
    let refreshed = result.unwrap();
    assert_eq!(
        numbers(refreshed.patches.iter().map(|patch| &patch.media_id)),
        [LISTED_MEDIA_ID, UNLISTED_MEDIA_ID]
    );
    assert_eq!(refreshed.patches[0].popularity, 500);
    let listed: Vec<_> = refreshed
        .list_entries
        .iter()
        .map(|entry| (entry.media_id.get(), entry.list_status, entry.score.get()))
        .collect();
    assert_eq!(listed, [(LISTED_MEDIA_ID, MediaListStatus::Current, 80)]);
    assert_eq!(numbers(&refreshed.unlisted_media_ids), [UNLISTED_MEDIA_ID]);
    assert_eq!(
        variables,
        json!({ "mediaIds": [11, 12], "perPage": 2, "isSignedIn": true })
    );
    assert_eq!(sent_token.as_deref(), Some(ACCESS_TOKEN));
}

#[test]
fn patches_the_last_aired_episode_only_when_the_answer_carries_it() {
    let (result, _, _) = refresh_answered(fixture("signed_in"), Some(ACCESS_TOKEN));
    let episodes: Vec<_> = result
        .unwrap()
        .patches
        .iter()
        .map(|patch| patch.previous_aired_episode)
        .collect();
    assert_eq!(
        episodes,
        [AnsweredEpisode::Answered(Some(7)), AnsweredEpisode::NotAsked]
    );
}

#[test]
fn says_nothing_about_the_list_when_signed_out() {
    let (result, variables, sent_token) = refresh_answered(fixture("signed_out"), None);
    let refreshed = result.unwrap();
    assert!(refreshed.list_entries.is_empty() && refreshed.unlisted_media_ids.is_empty());
    assert_eq!(variables["isSignedIn"], false);
    assert_eq!(sent_token, None);
}

#[test]
fn fails_without_data_when_the_request_fails_or_the_answer_is_not_a_page() {
    let refused = Run::start(|_, _| Ok(error_reply(400, "bad request")));
    assert!(matches!(
        refresh_with(&refused, None),
        Err(EntryRefreshFailure::Request(_))
    ));
    let (unreadable, _, _) = refresh_answered(json!({}), None);
    assert_eq!(unreadable, Err(EntryRefreshFailure::UnreadablePage));
}
