//! The expectations of the web tests `access_token.test.ts`, `reauthentication_state.test.ts` and
//! `sign_in_completion.test.ts`.
use std::sync::Mutex;

use serde_json::json;

use super::{
    ReauthenticationState, SignInCompletion, SignInOutcome, is_sign_in_pending, is_token_expired, mark_sign_in_pending,
    read_account_session, read_redirect_token, sign_out, viewer_query,
};
use crate::kernel::anilist_request::TransportResponse;
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::contracts::NonEmptyText;
use crate::kernel::locking::lock_ignoring_poison;
use crate::test_support::{ScratchDirectory, open_scratch_store};

/// `{"sub":"7","exp":2000000000}` without padding.
const FIXTURE_TOKEN: &str = "header.eyJzdWIiOiI3IiwiZXhwIjoyMDAwMDAwMDAwfQ.signature";
const EXPIRY_MS: u64 = 2_000_000_000_000;
const STARTED_AT_MS: u64 = 1_000_000;
const PENDING_MS: u64 = 600_000;
const UNAUTHORIZED_STATUS: u16 = 401;

fn seal(token: &str) -> Option<NonEmptyText> {
    NonEmptyText::try_from(format!("sealed:{token}")).ok()
}

fn viewer_run(accepts_token: bool) -> Run {
    Run::start(move |_, _| -> Result<TransportResponse, _> {
        Ok(if accepts_token {
            graphql_data_response(&[], &json!({ "Viewer": { "id": 7, "name": "viewer_name" } }))
        } else {
            error_reply(UNAUTHORIZED_STATUS, "Invalid token")
        })
    })
}

/// Completes a sign-in `waited_ms` after its start, or without any start.
fn complete(
    scratch: &ScratchDirectory,
    run: &Run,
    waited_ms: Option<u64>,
    seal_token: impl FnOnce(&str) -> Option<NonEmptyText>,
) -> SignInOutcome {
    let store = Mutex::new(open_scratch_store(scratch));
    if waited_ms.is_some() {
        mark_sign_in_pending(&lock_ignoring_poison(&store), i64::try_from(STARTED_AT_MS).unwrap()).unwrap();
    }
    let document = viewer_query().unwrap();
    let completion = SignInCompletion {
        pipeline: &run.pipeline,
        document: &document,
        now_ms: i64::try_from(STARTED_AT_MS + waited_ms.unwrap_or_default()).unwrap(),
    };
    let fragment = format!("#access_token={FIXTURE_TOKEN}&token_type=Bearer");
    completion
        .complete(&fragment, seal_token, || lock_ignoring_poison(&store))
        .unwrap()
}

#[test]
fn reads_the_token_and_its_expiry_from_a_redirect_fragment() {
    let fragment = format!("#access_token={FIXTURE_TOKEN}&token_type=Bearer&expires_in=31536000");
    let received = read_redirect_token(&fragment).unwrap();
    assert_eq!(received.access_token, FIXTURE_TOKEN);
    assert_eq!(received.expires_at_ms, Some(EXPIRY_MS));
    assert_eq!(read_redirect_token("#access_token=opaque").unwrap().expires_at_ms, None);
    for other in ["", "#", "#access_token=", "#section"] {
        assert!(read_redirect_token(other).is_none(), "{other}");
    }
}

#[test]
fn detects_expiry_and_the_pending_window() {
    assert!(!is_token_expired(Some(EXPIRY_MS), EXPIRY_MS - 1));
    assert!(is_token_expired(Some(EXPIRY_MS), EXPIRY_MS));
    assert!(!is_token_expired(None, EXPIRY_MS));
    let readings = [
        STARTED_AT_MS - 1,
        STARTED_AT_MS,
        STARTED_AT_MS + PENDING_MS,
        STARTED_AT_MS + PENDING_MS + 1,
    ]
    .map(|now_ms| is_sign_in_pending(Some(STARTED_AT_MS), now_ms));
    assert_eq!(readings, [false, true, true, false]);
    assert!(!is_sign_in_pending(None, STARTED_AT_MS));
}

#[test]
fn raises_reauthentication_once_until_cleared() {
    let state = ReauthenticationState::default();
    assert!(state.require());
    assert!(!state.require());
    assert!(state.is_required());
    state.clear();
    assert!(!state.is_required());
    assert!(state.require());
}

#[test]
fn stores_the_sealed_token_and_the_user_until_sign_out() {
    let scratch = ScratchDirectory::new("account_sign_in");
    let run = viewer_run(true);
    assert_eq!(complete(&scratch, &run, Some(0), seal), SignInOutcome::SignedIn);
    let mut connection = open_scratch_store(&scratch);
    let session = read_account_session(&connection).unwrap().unwrap();
    assert_eq!(session.sealed_access_token, seal(FIXTURE_TOKEN).unwrap());
    assert_eq!((session.user_id.get(), session.user_name.as_str()), (7, "viewer_name"));
    sign_out(&mut connection).unwrap();
    assert_eq!(read_account_session(&connection).unwrap(), None);
}

#[test]
fn stores_nothing_for_an_unawaited_late_or_refused_token() {
    for (case_name, accepts_token, waited_ms, expected, sent_requests) in [
        ("no_start", true, None, SignInOutcome::Ignored, 0),
        ("late", true, Some(PENDING_MS + 1), SignInOutcome::Ignored, 0),
        ("refused", false, Some(0), SignInOutcome::Failed, 1),
    ] {
        let scratch = ScratchDirectory::new(case_name);
        let run = viewer_run(accepts_token);
        assert_eq!(complete(&scratch, &run, waited_ms, seal), expected, "{case_name}");
        assert_eq!(
            lock_ignoring_poison(&run.transport.sent).len(),
            sent_requests,
            "{case_name}"
        );
        assert_eq!(read_account_session(&open_scratch_store(&scratch)).unwrap(), None);
    }
}

#[test]
fn a_sign_out_wins_over_a_running_viewer_request() {
    let scratch = ScratchDirectory::new("account_sign_out_race");
    let run = viewer_run(true);
    // Sealing happens after the answer and before the store, so it stands for "while the request ran".
    let outcome = complete(&scratch, &run, Some(0), |token| {
        sign_out(&mut open_scratch_store(&scratch)).unwrap();
        seal(token)
    });
    assert_eq!(outcome, SignInOutcome::Ignored);
    assert_eq!(read_account_session(&open_scratch_store(&scratch)).unwrap(), None);
}
