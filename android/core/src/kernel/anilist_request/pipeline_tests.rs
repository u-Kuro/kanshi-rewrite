use std::sync::Arc;

use super::pipeline_test_support::{Run, data_reply, error_reply, response, unreachable_reply};
use super::request_pipeline::outage_backoff_milliseconds;
use super::{ANILIST_GRAPHQL_URL, FailureKind, TransportError, VariantLabel};
use crate::kernel::contracts::HttpsUrl;
use crate::kernel::locking::lock_ignoring_poison;

/// A browser or proxy can hide a 429 as a bare network failure for the whole 60 s window.
#[test]
fn outage_retries_outlast_a_429_the_transport_cannot_see() {
    let run = Run::start(|_, passed| {
        if passed < 60_000 {
            unreachable_reply()
        } else {
            Ok(data_reply(&[]))
        }
    });
    assert_eq!(run.send().expect("answered").attempt_count, 6);
    assert_eq!(run.send_times(), [0, 2_000, 6_000, 14_000, 30_000, 62_000]);
}

#[test]
fn outage_retries_run_out() {
    let run = Run::start(|_, _| Ok(response(503, &[], "<html>down</html>")));
    let failure = run.send().expect_err("outage");
    assert_eq!(failure.kind, FailureKind::OutageRetriesExhausted);
    assert_eq!(failure.attempt_count, 6);
    assert_eq!(
        lock_ignoring_poison(&run.clock.0).sleeps,
        [2_000, 4_000, 8_000, 16_000, 32_000]
    );
    assert_eq!(outage_backoff_milliseconds(6), 60_000);
}

#[test]
fn rate_limited_answers_wait_the_retry_after_time_then_give_up() {
    let run = Run::start(|_, _| Ok(response(429, &[("Retry-After", "7")], "")));
    let failure = run.send().expect_err("rate limited");
    assert_eq!(failure.kind, FailureKind::RateLimitRetriesExhausted);
    assert_eq!(run.send_times(), [0, 7_000, 14_000, 21_000]);
}

#[test]
fn the_wait_after_a_429_follows_its_headers() {
    let cases: [(&[(&str, &str)], u64); 3] = [
        (&[("x-ratelimit-reset", "20000")], 300_000),
        (&[("Retry-After", "soon")], 60_000),
        (&[("Retry-After", "5"), ("X-RateLimit-Reset", "1040")], 40_000),
    ];
    for (headers, expected_wait) in cases {
        let run = Run::start(move |call, _| {
            if call == 0 {
                Ok(response(429, headers, ""))
            } else {
                Ok(data_reply(&[]))
            }
        });
        run.send().expect("answered after the wait");
        assert_eq!(run.send_times(), [0, expected_wait]);
    }
}

#[test]
fn the_advertised_limit_and_a_spent_allowance_space_the_next_request() {
    let cases: [(&[(&str, &str)], u64); 2] = [
        (&[("x-ratelimit-limit", "90")], 667),
        (&[("X-RateLimit-Remaining", "0"), ("X-RateLimit-Reset", "1030")], 30_000),
    ];
    for (headers, expected_time) in cases {
        let run = Run::start(move |_, _| Ok(data_reply(headers)));
        run.send().expect("first");
        run.send().expect("second");
        assert_eq!(run.send_times(), [0, expected_time]);
    }
}

#[test]
fn a_block_noted_during_a_sleep_extends_the_wait() {
    let run = Run::start(|_, _| Ok(data_reply(&[])));
    run.send().expect("first");
    let limiter = Arc::clone(&run.limiter);
    lock_ignoring_poison(&run.clock.0).during_next_sleep = Some(Box::new(move || {
        limiter.note_response(&response(429, &[("Retry-After", "10")], ""), 1_002_000);
    }));
    run.send().expect("second");
    assert_eq!(run.send_times(), [0, 12_000]);
}

#[test]
fn only_a_refused_query_text_moves_down_the_ladder_and_the_winner_is_remembered() {
    let run = Run::start(|call, _| {
        if call == 0 {
            Ok(error_reply(400, "Cannot query field \"x\" on type \"Media\"."))
        } else {
            Ok(data_reply(&[]))
        }
    });
    let first = run.send().expect("essential answers");
    assert_eq!((first.variant_label, first.attempt_count), (VariantLabel::Essential, 2));
    assert!(first.is_degraded());
    assert_eq!(run.send().expect("remembered").attempt_count, 1);
    assert!(
        lock_ignoring_poison(&run.transport.sent)[2]
            .body_text
            .contains("query essential")
    );
}

#[test]
fn failures_that_are_not_retried_end_the_request() {
    let cases = [
        (400, "Invalid token", FailureKind::AuthenticationFailed, 1),
        (401, "Unauthorized.", FailureKind::AuthenticationFailed, 1),
        (403, "Your IP address has been blocked.", FailureKind::IpBlocked, 1),
        (404, "Not Found.", FailureKind::Unexpected, 1),
        (200, "Not Found.", FailureKind::Unexpected, 1),
        (
            400,
            "Unknown argument \"version\".",
            FailureKind::AllVariantsRejected,
            2,
        ),
    ];
    for (status, message, kind, attempt_count) in cases {
        let run = Run::start(move |_, _| Ok(error_reply(status, message)));
        let failure = run.send().expect_err(message);
        assert_eq!(
            (failure.kind, failure.attempt_count),
            (kind, attempt_count),
            "{status} {message}"
        );
        assert_eq!(failure.error_messages, [message]);
    }
}

#[test]
fn a_partial_answer_keeps_its_data_and_messages() {
    let run = Run::start(|_, _| {
        Ok(response(
            200,
            &[],
            r#"{"data":{"a":1},"errors":[{"message":"partial"}]}"#,
        ))
    });
    let answer = run.send().expect("partial");
    assert_eq!(answer.data.get(), r#"{"a":1}"#);
    assert_eq!(answer.error_messages, ["partial"]);
}

#[test]
fn a_cancelled_sleep_or_send_ends_the_run() {
    let asleep = Run::start(|_, _| unreachable_reply());
    lock_ignoring_poison(&asleep.clock.0).cancels_sleeps = true;
    let sending = Run::start(|_, _| Err(TransportError::Cancelled));
    for run in [asleep, sending] {
        let failure = run.send().expect_err("cancelled");
        assert_eq!((failure.kind, failure.attempt_count), (FailureKind::Cancelled, 1));
    }
}

#[test]
fn a_token_only_ever_goes_to_the_compiled_in_address() {
    let manifest_url = HttpsUrl::try_from("https://mirror.example/graphql".to_owned()).expect("https");
    let run = Run::start(|_, _| Ok(data_reply(&[])));
    run.send_as(Some("secret"), Some(&manifest_url)).expect("signed in");
    run.send_as(None, Some(&manifest_url)).expect("anonymous");
    let sent = lock_ignoring_poison(&run.transport.sent);
    assert_eq!(sent[0].url, ANILIST_GRAPHQL_URL);
    assert_eq!(sent[1].url, manifest_url.as_str());
    assert_eq!(
        sent[0].body_text,
        r#"{"query":"query current","variables":{"page_size":1}}"#
    );
}
