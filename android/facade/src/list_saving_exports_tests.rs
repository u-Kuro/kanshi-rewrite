use std::sync::{Arc, Mutex};

use kanshi_core::kernel::contracts::NonEmptyText;
use kanshi_core::slices::account::{AccountSession, mark_sign_in_pending, store_session_if_pending};
use kanshi_core::slices::user_list::{UserListState, replace_user_list};

use crate::account_exports::AccountSummary;
use crate::core_facade::KanshiCore;
use crate::list_editing_exports::{ListDraftItem, ListStatusKind};
use crate::list_saving_exports::{EditedFieldKind, ListEditMismatch, ListRefreshOutcome, ListSaveOutcome, ListSaving};
use crate::platform_seams::{PlatformHttpRequest, PlatformHttpResponse, PlatformTransport, PlatformTransportError};
use crate::test_support::{ACCESS_TOKEN, FixedVault, NOW_MILLISECONDS, ScratchDirectory, SleepingClock};

const SAVE_ANSWER: &str = r#"{"data":{"SaveMediaListEntry":{"media":{"id":7},"progress":3,"progressVolumes":0,"score":80,"status":"CURRENT"}}}"#;

/// The refetched list still has the old score, so that edit did not stick.
const ANIME_LIST_ANSWER: &str = r#"{"data":{"MediaListCollection":{"hasNextChunk":false,"user":{"updatedAt":20},
    "lists":[{"isCustomList":false,"entries":[
        {"media":{"id":7},"progress":3,"progressVolumes":0,"score":0,"status":"CURRENT"}]}]}}}"#;

const MANGA_LIST_ANSWER: &str =
    r#"{"data":{"MediaListCollection":{"hasNextChunk":false,"user":{"updatedAt":20},"lists":[]}}}"#;

#[derive(Default)]
struct FakeAniList {
    request_bodies: Mutex<Vec<String>>,
}

impl PlatformTransport for FakeAniList {
    fn send(&self, request: PlatformHttpRequest) -> Result<PlatformHttpResponse, PlatformTransportError> {
        assert!(
            request
                .access_token
                .as_deref()
                .is_none_or(|token| token == ACCESS_TOKEN)
        );
        let body_text = if request.body_text.contains("SaveMediaListEntry") {
            SAVE_ANSWER
        } else if request.body_text.contains("MANGA") {
            MANGA_LIST_ANSWER
        } else {
            ANIME_LIST_ANSWER
        };
        self.request_bodies.lock().unwrap().push(request.body_text);
        Ok(PlatformHttpResponse {
            status: 200,
            headers: Vec::new(),
            body_text: body_text.to_owned(),
        })
    }
}

fn text(value: &str) -> NonEmptyText {
    NonEmptyText::try_from(value.to_owned()).unwrap()
}

fn sign_in(core: &KanshiCore, expires_at_ms: i64) {
    let mut connection = core.locked_connection();
    mark_sign_in_pending(&connection, 0).unwrap();
    let session = AccountSession {
        sealed_access_token: text("sealed-token"),
        expires_at_ms: Some(expires_at_ms),
        user_id: 1.try_into().unwrap(),
        user_name: text("reader"),
    };
    assert!(store_session_if_pending(&mut connection, &session).unwrap());
    let state = UserListState {
        username: text("reader"),
        user_updated_at: 10,
    };
    replace_user_list(&mut connection, &state, &[]).unwrap();
}

#[test]
fn a_saved_edit_is_stored_and_later_compared_with_the_refetched_list() {
    let scratch = ScratchDirectory::new("list-saving");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let anilist = Arc::new(FakeAniList::default());
    let saving = ListSaving::new(
        Arc::clone(&core),
        anilist.clone(),
        Arc::new(SleepingClock::default()),
        Arc::new(FixedVault),
    )
    .unwrap();
    let mut draft = core.read_list_draft(7).unwrap();
    assert_eq!(draft.list_status, None);
    assert!(!core.check_list_draft(7, draft.clone()).unwrap().can_save);
    draft = ListDraftItem {
        list_status: Some(ListStatusKind::Current),
        score_text: "80".to_owned(),
        progress_text: "3".to_owned(),
        ..draft
    };
    assert!(core.check_list_draft(7, draft.clone()).unwrap().can_save);

    let signed_out = saving.save_list_draft(7, draft.clone()).unwrap();
    assert_eq!(signed_out, ListSaveOutcome::SignInRequired);
    sign_in(&core, i64::MAX);
    assert_eq!(
        core.read_account_summary(NOW_MILLISECONDS).unwrap(),
        Some(AccountSummary {
            user_name: "reader".to_owned(),
            is_expired: false,
        })
    );

    let saved = saving.save_list_draft(7, draft.clone()).unwrap();
    assert!(matches!(saved, ListSaveOutcome::Saved { .. }), "{saved:?}");
    assert_eq!(core.read_list_draft(7).unwrap().score_text, "80");

    assert_eq!(saving.refresh_stored_list().unwrap(), ListRefreshOutcome::EditsPending);

    assert_eq!(
        saving.check_saved_edits().unwrap(),
        vec![ListEditMismatch {
            media_id: 7,
            fields: vec![EditedFieldKind::Score],
        }]
    );
    assert_eq!(core.read_list_draft(7).unwrap().score_text, "0");
    assert_eq!(saving.check_saved_edits().unwrap(), Vec::new());
    // One save, then the anime and the manga list.
    assert_eq!(anilist.request_bodies.lock().unwrap().len(), 3);

    core.sign_out_account().unwrap();
    assert_eq!(core.read_account_summary(NOW_MILLISECONDS).unwrap(), None);
}

#[test]
fn the_list_is_read_again_and_an_old_token_reads_the_public_list() {
    let scratch = ScratchDirectory::new("list-refresh");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let saving = ListSaving::new(
        Arc::clone(&core),
        Arc::new(FakeAniList::default()),
        Arc::new(SleepingClock::default()),
        Arc::new(FixedVault),
    )
    .unwrap();
    assert_eq!(saving.refresh_stored_list().unwrap(), ListRefreshOutcome::SignedOut);

    for (expires_at_ms, is_sign_in_required) in [(i64::MAX, false), (0, true)] {
        sign_in(&core, expires_at_ms);
        assert_eq!(
            saving.refresh_stored_list().unwrap(),
            ListRefreshOutcome::Refreshed {
                entry_count: 1,
                is_sign_in_required,
                is_list_changed: true,
            }
        );
    }
    assert_eq!(
        saving.refresh_stored_list().unwrap(),
        ListRefreshOutcome::Refreshed {
            entry_count: 1,
            is_sign_in_required: true,
            is_list_changed: false,
        }
    );
}
