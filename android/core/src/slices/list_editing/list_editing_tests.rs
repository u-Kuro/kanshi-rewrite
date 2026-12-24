//! The expectations of the web tests `list_entry_draft.test.ts`, `save_list_entry.test.ts` and
//! `edit_confirmation.test.ts`.
use std::num::NonZeroU32;

use serde_json::{Value, json};

use super::{
    EditConfirmation, EditedField, ListEditDifference, ListEntryChange, ListEntryDraft, SaveListEntryResult,
    read_list_entry_draft, save_list_entry, save_list_entry_mutation,
};
use crate::kernel::anilist_request::TransportResponse;
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::contracts::PercentScore;
use crate::kernel::locking::lock_ignoring_poison;
use crate::slices::user_list::{MediaListStatus, UserListEntry};

const FIRST_SHOW: u32 = 1;
const SECOND_SHOW: u32 = 2;
const ACCESS_TOKEN: &str = "editing_test_token";
const BAD_REQUEST_STATUS: u16 = 400;
const UNAUTHORIZED_STATUS: u16 = 401;
const OUTAGE_STATUS: u16 = 500;

fn media_id(number: u32) -> NonZeroU32 {
    NonZeroU32::new(number).unwrap()
}

fn percent(number: u8) -> PercentScore {
    PercentScore::try_from(number).unwrap()
}

fn entry(show: u32, score: u8, progress: u32) -> UserListEntry {
    UserListEntry {
        media_id: media_id(show),
        list_status: MediaListStatus::Current,
        score: percent(score),
        progress,
        progress_volumes: 0,
    }
}

fn change(show: u32) -> ListEntryChange {
    ListEntryChange {
        media_id: media_id(show),
        list_status: None,
        score: None,
        progress: None,
        progress_volumes: None,
    }
}

fn score_change(show: u32) -> ListEntryChange {
    ListEntryChange {
        score: Some(percent(1)),
        ..change(show)
    }
}

#[test]
fn a_draft_with_nothing_new_or_a_refused_number_saves_nothing() {
    let stored = entry(FIRST_SHOW, 0, 1);
    let untouched = ListEntryDraft::of(Some(&stored));
    let typed = |edit: fn(&mut ListEntryDraft)| {
        let mut draft = untouched.clone();
        edit(&mut draft);
        let reading = read_list_entry_draft(stored.media_id, Some(&stored), &draft);
        assert_eq!(reading.change, None, "{draft:?}");
        reading.is_invalid
    };
    assert!(!typed(|_| {}));
    assert!(!typed(|draft| {
        draft.score_text.clear();
        draft.progress_text = " ".to_owned();
    }));
    assert!(typed(|draft| draft.score_text = "101".to_owned()));
    assert!(typed(|draft| draft.progress_text = "1.5".to_owned()));
    assert!(typed(|draft| draft.volumes_text = "-1".to_owned()));
}

#[test]
fn a_draft_sends_only_what_differs_or_was_filled_in() {
    let stored = entry(FIRST_SHOW, 0, 1);
    let draft = ListEntryDraft {
        list_status: Some(MediaListStatus::Completed),
        score_text: "90".to_owned(),
        ..ListEntryDraft::of(Some(&stored))
    };
    let expected = ListEntryChange {
        list_status: Some(MediaListStatus::Completed),
        score: Some(percent(90)),
        ..change(FIRST_SHOW)
    };
    assert_eq!(
        read_list_entry_draft(stored.media_id, Some(&stored), &draft).change,
        Some(expected)
    );
    let unlisted = ListEntryDraft {
        volumes_text: "1".to_owned(),
        ..ListEntryDraft::of(None)
    };
    let expected = ListEntryChange {
        progress_volumes: Some(1),
        ..change(FIRST_SHOW)
    };
    assert_eq!(
        read_list_entry_draft(stored.media_id, None, &unlisted).change,
        Some(expected)
    );
}

fn save_with(change: &ListEntryChange, reply: fn() -> TransportResponse) -> (SaveListEntryResult, Value) {
    let run = Run::start(move |_, _| Ok(reply()));
    let document = save_list_entry_mutation().unwrap();
    let result = save_list_entry(&run.pipeline, &document, ACCESS_TOKEN, change);
    let sent = lock_ignoring_poison(&run.transport.sent);
    assert_eq!(sent[0].access_token.as_deref(), Some(ACCESS_TOKEN));
    let mut body: Value = serde_json::from_str(&sent[0].body_text).unwrap();
    (result, body["variables"].take())
}

fn saved_reply() -> TransportResponse {
    graphql_data_response(
        &[],
        &json!({ "SaveMediaListEntry": {
            "media": { "id": FIRST_SHOW }, "progress": 1, "progressVolumes": 1, "score": 0, "status": "CURRENT"
        }}),
    )
}

#[test]
fn a_save_sends_each_changed_field_under_its_anilist_name_and_nothing_else() {
    let every_field = ListEntryChange {
        list_status: Some(MediaListStatus::Paused),
        score: Some(percent(1)),
        progress: Some(2),
        progress_volumes: Some(1),
        ..change(FIRST_SHOW)
    };
    let (result, variables) = save_with(&every_field, saved_reply);
    assert_eq!(
        variables,
        json!({ "mediaId": 1, "status": "PAUSED", "scoreRaw": 1, "progress": 2, "progressVolumes": 1 })
    );
    let saved = UserListEntry {
        progress_volumes: 1,
        ..entry(FIRST_SHOW, 0, 1)
    };
    assert_eq!(result, SaveListEntryResult::Saved(saved));
    let zero_score = ListEntryChange {
        score: Some(percent(0)),
        ..change(FIRST_SHOW)
    };
    let (_, variables) = save_with(&zero_score, saved_reply);
    assert_eq!(variables, json!({ "mediaId": 1, "scoreRaw": 0 }));
}

#[test]
fn a_save_reports_how_it_failed() {
    let result_of = |reply| save_with(&score_change(FIRST_SHOW), reply).0;
    assert_eq!(
        result_of(|| error_reply(UNAUTHORIZED_STATUS, "Invalid token")),
        SaveListEntryResult::SignInRequired
    );
    assert_eq!(
        result_of(|| error_reply(BAD_REQUEST_STATUS, "refused_value_message")),
        SaveListEntryResult::Rejected(vec!["refused_value_message".to_owned()])
    );
    assert_eq!(
        result_of(|| error_reply(OUTAGE_STATUS, "down")),
        SaveListEntryResult::NotSaved
    );
    assert_eq!(
        result_of(|| graphql_data_response(&[], &json!({}))),
        SaveListEntryResult::NotSaved
    );
}

fn score_differences(shows: &[u32]) -> Vec<ListEditDifference> {
    shows
        .iter()
        .map(|show| ListEditDifference {
            media_id: media_id(*show),
            field_names: vec![EditedField::Score],
        })
        .collect()
}

#[test]
fn a_check_names_only_the_edited_fields_that_differ() {
    let mut confirmation = EditConfirmation::default();
    let first = ListEntryChange {
        progress: Some(0),
        ..score_change(FIRST_SHOW)
    };
    confirmation.add_saved_edit(&first, entry(FIRST_SHOW, 1, 0));
    confirmation.add_saved_edit(&score_change(SECOND_SHOW), entry(SECOND_SHOW, 1, 0));
    let batch = confirmation.begin_check();
    let checked = confirmation.finish_check(batch.clone(), Some(&[entry(FIRST_SHOW, 0, 0)]));
    assert_eq!(checked.differences, score_differences(&[FIRST_SHOW, SECOND_SHOW]));
    let matching = [entry(FIRST_SHOW, 1, 0), entry(SECOND_SHOW, 1, 0)];
    assert!(
        confirmation
            .finish_check(batch.clone(), Some(&matching))
            .differences
            .is_empty()
    );
    assert!(confirmation.finish_check(batch, None).differences.is_empty());
    assert!(confirmation.begin_check().is_empty());
}

#[test]
fn an_edit_made_during_a_refetch_goes_back_over_the_list_and_is_checked_next() {
    let mut confirmation = EditConfirmation::default();
    confirmation.add_saved_edit(&score_change(FIRST_SHOW), entry(FIRST_SHOW, 1, 0));
    let batch = confirmation.begin_check();
    let progress_change = ListEntryChange {
        progress: Some(0),
        ..change(FIRST_SHOW)
    };
    confirmation.add_saved_edit(&progress_change, entry(FIRST_SHOW, 1, 0));
    let stale_list = [entry(FIRST_SHOW, 0, 0)];
    let checked = confirmation.finish_check(batch, Some(&stale_list));
    assert_eq!(checked.entries_to_store_again, [entry(FIRST_SHOW, 1, 0)]);
    assert!(checked.differences.is_empty());
    let batch = confirmation.begin_check();
    let checked = confirmation.finish_check(batch, Some(&stale_list));
    assert_eq!(checked.differences, score_differences(&[FIRST_SHOW]));
}
