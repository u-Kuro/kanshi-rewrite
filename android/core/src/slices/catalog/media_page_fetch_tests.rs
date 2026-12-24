use std::num::NonZeroU8;

use serde_json::{Value, json};

use super::media_entry::MediaId;
use super::media_object_adapter::AdaptedMedia;
use super::media_page_fetch::{
    CollectedPages, MediaFetchFailure, MediaFetchFailureReason, MediaPageFetch, MediaPageReceiver, unusable_media_list,
};
use super::page_queries::MediaFetchDocuments;
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::anilist_request::pipeline_test_support::{Run, graphql_data_response, unreachable_reply};
use crate::kernel::anilist_request::{FailureKind, TransportResponse};
use crate::kernel::locking::lock_ignoring_poison;

const REFUSAL: &str = "disk full";
const LAST_MEDIA_ID: Option<u32> = Some(10);
const CHANGE_TIME: u32 = 1_700_000_000;

#[derive(Default)]
struct RecordingReceiver {
    entry_count: usize,
    windows: Vec<(u32, u32)>,
    refuses: bool,
}

impl MediaPageReceiver for RecordingReceiver {
    type Error = &'static str;

    fn receive_page_entries(&mut self, entries: Vec<AdaptedMedia>) -> Result<(), Self::Error> {
        self.entry_count += entries.len();
        if self.refuses { Err(REFUSAL) } else { Ok(()) }
    }

    fn report_window_read(&mut self, window_id_count: u32, highest_media_id: MediaId) {
        self.windows.push((window_id_count, highest_media_id.get()));
    }

    fn log_error_messages(&mut self, _: &[String]) {}
}

fn page_reply(has_next_page: bool, media: &Value) -> TransportResponse {
    graphql_data_response(
        &[],
        &json!({ "Page": { "pageInfo": { "hasNextPage": has_next_page }, "media": media } }),
    )
}

fn media_reply(media: &Value) -> TransportResponse {
    graphql_data_response(&[], &json!({ "Page": { "media": media } }))
}

fn empty_page_reply() -> TransportResponse {
    page_reply(false, &json!([]))
}

/// The first and last id of every page request.
fn asked_windows(run: &Run) -> Vec<(u64, u64)> {
    lock_ignoring_poison(&run.transport.sent)
        .iter()
        .filter_map(|sent| {
            let body: Value = serde_json::from_str(&sent.body_text).unwrap();
            let media_ids = body["variables"]["mediaIds"].as_array()?;
            Some((media_ids.first()?.as_u64()?, media_ids.last()?.as_u64()?))
        })
        .collect()
}

fn with_fetch<Outcome>(
    run: &Run,
    last_media_id: Option<u32>,
    use_fetch: impl FnOnce(MediaPageFetch) -> Outcome,
) -> Outcome {
    use_fetch(MediaPageFetch {
        pipeline: &run.pipeline,
        documents: &MediaFetchDocuments::read().unwrap(),
        manifest_endpoint_url: None,
        media_type: MediaType::Anime,
        page_size: NonZeroU8::new(2).unwrap(),
        first_media_id: MediaId::MIN,
        last_media_id: last_media_id.and_then(MediaId::new),
    })
}

fn fetch(
    run: &Run,
    last_media_id: Option<u32>,
    receiver: &mut RecordingReceiver,
) -> Result<CollectedPages, MediaFetchFailure<&'static str>> {
    with_fetch(run, last_media_id, |media_fetch| media_fetch.run(receiver))
}

fn failure_reason(run: &Run, receiver: &mut RecordingReceiver) -> MediaFetchFailureReason<&'static str> {
    let failure = fetch(run, LAST_MEDIA_ID, receiver).unwrap_err();
    assert_eq!(
        (failure.failed_window_first_id, failure.pages_read_count),
        (MediaId::MIN, 0)
    );
    failure.reason
}

#[test]
fn walks_the_windows_up_to_the_highest_id() {
    let run = Run::start(|call_number, _| match call_number {
        0 => Ok(media_reply(&json!([{ "id": 1500 }]))),
        _ => Ok(empty_page_reply()),
    });
    let mut receiver = RecordingReceiver::default();
    let collected = fetch(&run, None, &mut receiver).unwrap();
    assert_eq!((collected.page_count, collected.degraded), (2, false));
    assert_eq!(asked_windows(&run), [(1, 1000), (1001, 1500)]);
    assert_eq!(receiver.windows, [(1000, 1500), (500, 1500)]);
}

#[test]
fn continues_after_the_last_id_of_a_full_page() {
    let run = Run::start(|call_number, _| match call_number {
        0 => Ok(page_reply(false, &json!([{ "id": 3 }, { "id": 4 }]))),
        _ => Ok(empty_page_reply()),
    });
    let collected = fetch(&run, LAST_MEDIA_ID, &mut RecordingReceiver::default()).unwrap();
    assert_eq!(collected.report.invalid_entry_count, 2);
    assert_eq!(asked_windows(&run), [(1, 10), (5, 10)]);
}

#[test]
fn stops_with_the_reason() {
    let receiver = &mut RecordingReceiver::default();
    let repeating = Run::start(|_, _| Ok(page_reply(true, &json!([]))));
    assert_eq!(failure_reason(&repeating, receiver), unusable_media_list());
    let offline = Run::start(|_, _| unreachable_reply());
    assert_eq!(
        failure_reason(&offline, receiver),
        MediaFetchFailureReason::RequestFailed(FailureKind::OutageRetriesExhausted)
    );
    receiver.refuses = true;
    let answering = Run::start(|_, _| Ok(empty_page_reply()));
    assert_eq!(
        failure_reason(&answering, receiver),
        MediaFetchFailureReason::ReceiverFailed(REFUSAL)
    );
}

#[test]
fn reads_the_latest_change_time() {
    let run = Run::start(|call_number, _| match call_number {
        0 => Ok(media_reply(&json!([{ "updatedAt": CHANGE_TIME }]))),
        _ => Ok(media_reply(&json!([]))),
    });
    let ask = || {
        with_fetch(&run, None, |media_fetch| {
            media_fetch.request_latest_change_time(&mut RecordingReceiver::default())
        })
    };
    assert_eq!(ask(), Ok(CHANGE_TIME));
    assert_eq!(ask().unwrap_err().reason, unusable_media_list());
}
