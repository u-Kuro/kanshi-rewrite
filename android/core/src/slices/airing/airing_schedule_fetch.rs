//! Every upcoming episode of a scope. A time cursor moves through them, because `AniList` only
//! accepts a few page numbers.
use std::collections::{BTreeMap, BTreeSet};
use std::num::{NonZeroU8, NonZeroU32};

use serde_json::{Map, Value, json};

use super::airing_page_adapter::adapt_airing_page;
use super::airing_record::{AiringScheduleRecord, AiringScope};
use crate::kernel::anilist_request::{
    FailureKind, PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::kernel::contracts::HttpsUrl;
use crate::slices::catalog::{MEDIA_IDS_VARIABLE, PAGE_SIZE_VARIABLE};

const AIRING_REQUEST_KIND: &str = "airing_schedules";
/// The most rows `AniList` returns for one request.
pub const MAXIMUM_AIRING_ROWS_PER_REQUEST: NonZeroU8 = NonZeroU8::MIN.saturating_add(49);

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn airing_schedules_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/airing_schedules.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

#[derive(Debug, PartialEq, Eq)]
pub enum AiringFetchFailure {
    RequestFailed(FailureKind),
    PageUnusable,
    /// A request brought nothing past the cursor, so asking again would loop.
    CursorStuck,
}

#[derive(Debug, PartialEq, Eq)]
pub struct CompletedAiringFetch {
    pub records: Vec<AiringScheduleRecord>,
    /// For the log: an unreadable row in the second of the cursor is met, and counted, again.
    pub unreadable_row_count: usize,
}

/// The last second reached and the rows already received at it, which the next request leaves out.
struct TimeCursor {
    airing_at_seconds: NonZeroU32,
    schedule_ids: BTreeSet<NonZeroU32>,
}

/// The cursor after an answer, or `None` when the answer did not move it.
fn advance_cursor(cursor: Option<TimeCursor>, records: &[AiringScheduleRecord]) -> Option<TimeCursor> {
    let airing_at_seconds = records.last()?.airing_at_seconds;
    let previous_second = cursor.as_ref().map(|previous| previous.airing_at_seconds);
    let mut schedule_ids = cursor
        .filter(|previous| previous.airing_at_seconds == airing_at_seconds)
        .map(|previous| previous.schedule_ids)
        .unwrap_or_default();
    let known_count = schedule_ids.len();
    schedule_ids.extend(
        records
            .iter()
            .filter(|record| record.airing_at_seconds == airing_at_seconds)
            .map(|record| record.schedule_id),
    );
    let moved = previous_second.is_none_or(|previous| {
        airing_at_seconds > previous || (airing_at_seconds == previous && schedule_ids.len() > known_count)
    });
    moved.then_some(TimeCursor {
        airing_at_seconds,
        schedule_ids,
    })
}

pub struct AiringScheduleFetch<'run> {
    pub pipeline: &'run RequestPipeline,
    pub document: &'run QueryDocument,
    pub manifest_endpoint_url: Option<&'run HttpsUrl>,
    /// Capped at [`MAXIMUM_AIRING_ROWS_PER_REQUEST`].
    pub rows_per_request: NonZeroU8,
}

impl AiringScheduleFetch<'_> {
    /// Every upcoming episode in the scope. A partial list is never returned, so a store never drops
    /// rows by mistake.
    ///
    /// # Errors
    /// When a request fails, an answer is not a page, or the cursor stops moving.
    pub fn run(
        &self,
        scope: AiringScope<'_>,
        log_error_messages: &mut dyn FnMut(&[String]),
    ) -> Result<CompletedAiringFetch, AiringFetchFailure> {
        let rows_per_request = self.rows_per_request.min(MAXIMUM_AIRING_ROWS_PER_REQUEST);
        let mut records_by_schedule_id = BTreeMap::new();
        let mut unreadable_row_count = 0;
        let mut cursor = None;
        loop {
            let query_variables = build_query_variables(scope, rows_per_request, cursor.as_ref());
            let outcome = self.pipeline.send_request(&PipelineRequest {
                request_kind: AIRING_REQUEST_KIND,
                variant_ladder: &self.document.variant_ladder,
                query_variables: &query_variables,
                access_token: None,
                manifest_endpoint_url: self.manifest_endpoint_url,
            });
            let error_messages = match &outcome {
                Ok(answer) => &answer.error_messages,
                Err(failure) => &failure.error_messages,
            };
            if !error_messages.is_empty() {
                log_error_messages(error_messages);
            }
            let answer = outcome.map_err(|failure| AiringFetchFailure::RequestFailed(failure.kind))?;
            let page = adapt_airing_page(&answer.data).ok_or(AiringFetchFailure::PageUnusable)?;
            unreadable_row_count += page.raw_row_count - page.records.len();
            records_by_schedule_id.extend(page.records.iter().map(|record| (record.schedule_id, *record)));
            // A full page counts as "more" even if hasNextPage says no: one extra request costs less
            // than one skipped episode.
            if !page.has_next_page && page.raw_row_count < usize::from(rows_per_request.get()) {
                return Ok(CompletedAiringFetch {
                    records: records_by_schedule_id.into_values().collect(),
                    unreadable_row_count,
                });
            }
            cursor = Some(advance_cursor(cursor, &page.records).ok_or(AiringFetchFailure::CursorStuck)?);
        }
    }
}

fn build_query_variables(
    scope: AiringScope<'_>,
    rows_per_request: NonZeroU8,
    cursor: Option<&TimeCursor>,
) -> Map<String, Value> {
    let mut variables = Map::new();
    let mut set = |name: &str, value: Value| variables.insert(name.to_owned(), value);
    set(PAGE_SIZE_VARIABLE, json!(rows_per_request));
    if let Some(media_ids) = scope.media_ids {
        set(MEDIA_IDS_VARIABLE, json!(media_ids));
    }
    if let Some(airing_before_seconds) = scope.airing_before_seconds {
        set("airingAtLesser", json!(airing_before_seconds));
    }
    // "Greater than one second before" keeps the rows of the cursor second that did not fit into the
    // last answer.
    if let Some(cursor) = cursor {
        set("airingAtGreater", json!(cursor.airing_at_seconds.get() - 1));
        set("excludedIds", json!(cursor.schedule_ids));
    }
    variables
}
