//! The expectations of the web tests `airing_store.test.ts` and `airing_schedule_fetch.test.ts`.
use std::num::{NonZeroU8, NonZeroU32};

use rusqlite::Connection;
use serde_json::{Value, json};

use super::{
    AiringFetchFailure, AiringRefreshError, AiringScheduleFetch, AiringScheduleRecord, AiringScope, AiringUserState,
    MAXIMUM_AIRING_ROWS_PER_REQUEST, airing_schedules_query, read_airing_rows, read_airing_user_states,
    refresh_airing_schedules, replace_airing_rows, save_airing_user_state,
};
use crate::kernel::anilist_request::TransportResponse;
use crate::kernel::anilist_request::pipeline_test_support::{Run, error_reply, graphql_data_response};
use crate::kernel::locking::lock_ignoring_poison;
use crate::test_support::{ScratchDirectory, open_scratch_store};

const FIRST_MEDIA: u32 = 10;
const SECOND_MEDIA: u32 = 20;
const AIRED: u32 = 500;
const NOW_MS: u64 = 1_000_000;
const SOON: u32 = 2000;
const LATER: u32 = 3000;
const MOVED: u32 = 4000;
const FAR: u32 = 9000;
const SCHEDULE_ID_STRIDE: u32 = 100;
const UNAUTHORIZED_STATUS: u16 = 401;

fn number(value: u32) -> NonZeroU32 {
    NonZeroU32::new(value).unwrap()
}

fn episode_of(media_id: u32, episode: u32, airing_at_seconds: u32) -> AiringScheduleRecord {
    AiringScheduleRecord {
        schedule_id: number(media_id * SCHEDULE_ID_STRIDE + episode),
        media_id: number(media_id),
        episode,
        airing_at_seconds: number(airing_at_seconds),
    }
}

fn apply_fetch(connection: &mut Connection, records: &[AiringScheduleRecord], scope: AiringScope<'_>) {
    replace_airing_rows(connection, records, scope, NOW_MS).unwrap();
}

/// Each stored row with the time it moved from.
fn stored(connection: &Connection) -> Vec<(AiringScheduleRecord, Option<u32>)> {
    read_airing_rows(connection)
        .unwrap()
        .into_iter()
        .map(|row| (row.record, row.moved_from_seconds.map(NonZeroU32::get)))
        .collect()
}

fn unmoved(records: &[AiringScheduleRecord]) -> Vec<(AiringScheduleRecord, Option<u32>)> {
    records.iter().map(|record| (*record, None)).collect()
}

fn raw_row(record: &AiringScheduleRecord) -> Value {
    json!({
        "id": record.schedule_id,
        "mediaId": record.media_id,
        "episode": record.episode,
        "airingAt": record.airing_at_seconds,
    })
}

fn page_reply(has_next_page: bool, rows: &[Value]) -> TransportResponse {
    graphql_data_response(
        &[],
        &json!({ "Page": { "pageInfo": { "hasNextPage": has_next_page }, "airingSchedules": rows } }),
    )
}

fn fetch_of<'run>(
    run: &'run Run,
    document: &'run crate::kernel::anilist_request::QueryDocument,
    rows_per_request: NonZeroU8,
) -> AiringScheduleFetch<'run> {
    AiringScheduleFetch {
        pipeline: &run.pipeline,
        document,
        manifest_endpoint_url: None,
        rows_per_request,
    }
}

#[test]
fn keeps_episodes_of_one_second_and_a_later_episode_that_airs_first() {
    let scratch = ScratchDirectory::new("airing_order");
    let mut connection = open_scratch_store(&scratch);
    let first_later = episode_of(FIRST_MEDIA, 1, LATER);
    let second_soon = episode_of(FIRST_MEDIA, 2, SOON);
    let third_soon = episode_of(FIRST_MEDIA, 3, SOON);
    apply_fetch(
        &mut connection,
        &[first_later, second_soon, third_soon],
        AiringScope::default(),
    );
    assert_eq!(stored(&connection), unmoved(&[second_soon, third_soon, first_later]));
}

#[test]
fn a_moved_episode_keeps_its_earlier_time_through_later_fetches() {
    let scratch = ScratchDirectory::new("airing_moved");
    let mut connection = open_scratch_store(&scratch);
    let moved = episode_of(FIRST_MEDIA, 1, MOVED);
    for record in [episode_of(FIRST_MEDIA, 1, SOON), moved, moved] {
        apply_fetch(&mut connection, &[record], AiringScope::default());
    }
    assert_eq!(stored(&connection), vec![(moved, Some(SOON))]);
}

#[test]
fn removes_unlisted_upcoming_episodes_of_the_scope_only() {
    let scratch = ScratchDirectory::new("airing_scope");
    let mut connection = open_scratch_store(&scratch);
    let aired = episode_of(FIRST_MEDIA, 1, AIRED);
    let upcoming = episode_of(FIRST_MEDIA, 2, SOON);
    let far = episode_of(FIRST_MEDIA, 3, FAR);
    let other = episode_of(SECOND_MEDIA, 1, SOON);
    apply_fetch(&mut connection, &[aired, upcoming, far, other], AiringScope::default());
    let first_media = [number(FIRST_MEDIA)];
    let narrow = AiringScope {
        media_ids: Some(&first_media),
        airing_before_seconds: Some(number(LATER)),
    };
    apply_fetch(&mut connection, &[], narrow);
    assert_eq!(stored(&connection), unmoved(&[aired, other, far]));
    apply_fetch(&mut connection, &[], AiringScope::default());
    assert_eq!(stored(&connection), unmoved(&[aired]));
}

#[test]
fn a_refresh_stores_a_completed_fetch_and_a_failed_one_changes_nothing() {
    let scratch = ScratchDirectory::new("airing_refresh");
    let mut connection = open_scratch_store(&scratch);
    let soon = episode_of(FIRST_MEDIA, 1, SOON);
    let run = Run::start(move |request_index, _| {
        Ok(if request_index == 0 {
            page_reply(false, &[raw_row(&soon)])
        } else {
            error_reply(UNAUTHORIZED_STATUS, "Invalid token")
        })
    });
    let document = airing_schedules_query().unwrap();
    let fetch = fetch_of(&run, &document, MAXIMUM_AIRING_ROWS_PER_REQUEST);
    let mut refresh = || {
        refresh_airing_schedules(&fetch, AiringScope::default(), run.clock.as_ref(), &mut |_| {}, || {
            &mut connection
        })
        .map(|completed| completed.records)
    };
    assert_eq!(refresh().unwrap(), vec![soon]);
    assert!(matches!(
        refresh(),
        Err(AiringRefreshError::Fetch(AiringFetchFailure::RequestFailed(_)))
    ));
    assert_eq!(stored(&connection).len(), 1);
}

#[test]
fn moves_the_time_cursor_without_skipping_rows_of_one_second() {
    let records = [
        episode_of(FIRST_MEDIA, 1, SOON),
        episode_of(FIRST_MEDIA, 2, SOON),
        episode_of(FIRST_MEDIA, 3, SOON),
    ];
    let run = Run::start(move |request_index, _| {
        Ok(match request_index {
            0 => page_reply(true, &[raw_row(&records[0]), raw_row(&records[1])]),
            _ => page_reply(false, &[raw_row(&records[2]), json!({ "id": 1 })]),
        })
    });
    let document = airing_schedules_query().unwrap();
    let two_rows = NonZeroU8::new(3).unwrap();
    let completed = fetch_of(&run, &document, two_rows)
        .run(AiringScope::default(), &mut |_| {})
        .unwrap();
    assert_eq!(completed.records, records);
    assert_eq!(completed.unreadable_row_count, 1);
    let second_body: Value = serde_json::from_str(&lock_ignoring_poison(&run.transport.sent)[1].body_text).unwrap();
    assert_eq!(second_body["variables"]["airingAtGreater"], json!(SOON - 1));
    assert_eq!(
        second_body["variables"]["excludedIds"],
        json!([records[0].schedule_id, records[1].schedule_id])
    );
}

#[test]
fn stops_when_a_full_page_brings_nothing_new() {
    let soon = episode_of(FIRST_MEDIA, 1, SOON);
    let run = Run::start(move |_, _| Ok(page_reply(true, &[raw_row(&soon)])));
    let document = airing_schedules_query().unwrap();
    let outcome = fetch_of(&run, &document, NonZeroU8::MIN).run(AiringScope::default(), &mut |_| {});
    assert_eq!(outcome, Err(AiringFetchFailure::CursorStuck));
}

#[test]
fn sends_the_scope_as_query_variables() {
    let run = Run::start(|_, _| Ok(page_reply(false, &[])));
    let document = airing_schedules_query().unwrap();
    let first_media = [number(FIRST_MEDIA)];
    let scope = AiringScope {
        media_ids: Some(&first_media),
        airing_before_seconds: Some(number(SOON)),
    };
    fetch_of(&run, &document, MAXIMUM_AIRING_ROWS_PER_REQUEST)
        .run(scope, &mut |_| {})
        .unwrap();
    let body: Value = serde_json::from_str(&lock_ignoring_poison(&run.transport.sent)[0].body_text).unwrap();
    assert_eq!(body["variables"]["mediaIds"], json!([FIRST_MEDIA]));
    assert_eq!(body["variables"]["airingAtLesser"], json!(SOON));
}

#[test]
fn an_answer_that_is_no_page_and_a_failed_request_give_no_list() {
    let run = Run::start(|request_index, _| {
        Ok(if request_index == 0 {
            graphql_data_response(&[], &json!({}))
        } else {
            error_reply(UNAUTHORIZED_STATUS, "Invalid token")
        })
    });
    let document = airing_schedules_query().unwrap();
    let fetch = fetch_of(&run, &document, MAXIMUM_AIRING_ROWS_PER_REQUEST);
    let fetch_once = || fetch.run(AiringScope::default(), &mut |_| {});
    assert_eq!(fetch_once(), Err(AiringFetchFailure::PageUnusable));
    assert!(matches!(fetch_once(), Err(AiringFetchFailure::RequestFailed(_))));
}

#[test]
fn keeps_one_user_state_per_media() {
    let scratch = ScratchDirectory::new("airing_user_state");
    let connection = open_scratch_store(&scratch);
    let mut state = AiringUserState {
        media_id: number(FIRST_MEDIA),
        notifications_enabled: true,
        seen_episodes: [1, 2].into(),
        dismissed_episodes: [].into(),
    };
    save_airing_user_state(&connection, &state).unwrap();
    state.dismissed_episodes.insert(1);
    save_airing_user_state(&connection, &state).unwrap();
    assert_eq!(read_airing_user_states(&connection).unwrap(), vec![state]);
}
