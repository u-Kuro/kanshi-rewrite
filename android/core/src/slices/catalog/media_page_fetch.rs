//! Reads the catalog of one media type: one id cursor walks from the first id to the highest.
use std::num::NonZeroU8;

use serde_json::{Map, Value, json};

use super::first_media_value::{read_highest_media_id, read_latest_change_time};
use super::media_entry::MediaId;
use super::media_object_adapter::AdaptedMedia;
use super::media_object_adapter_constants::WHOLE_MEDIA_OBJECT_FIELD;
use super::media_page_adapter::{MediaPageReport, PAGE_FIELD, adapt_media_page};
use super::media_page_fetch_constants::{
    HIGHEST_MEDIA_ID_REQUEST_KIND, LATEST_CHANGE_REQUEST_KIND, MEDIA_ID_WINDOW_SIZE, MEDIA_IDS_VARIABLE,
    MEDIA_PAGE_REQUEST_KIND, MEDIA_TYPE_VARIABLE, PAGE_SIZE_VARIABLE, SORT_BY_ID, SORT_VARIABLE,
};
use super::page_queries::MediaFetchDocuments;
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::anilist_request::{Answer, FailureKind, PipelineRequest, QueryDocument, RequestPipeline};
use crate::kernel::contracts::HttpsUrl;

/// Takes what a fetch produces while it runs.
pub trait MediaPageReceiver {
    type Error;

    /// The entries of one page, handed over as it arrives so the catalog is never held whole.
    ///
    /// # Errors
    /// Ends the fetch.
    fn receive_page_entries(&mut self, entries: Vec<AdaptedMedia>) -> Result<(), Self::Error>;

    /// Told after each id window how many ids it covered and where the windows end, for the time estimate.
    fn report_window_read(&mut self, window_id_count: u32, highest_media_id: MediaId);

    /// Messages of a request. These requests are anonymous, so they hold no token.
    fn log_error_messages(&mut self, error_messages: &[String]);
}

#[derive(Debug, PartialEq, Eq)]
pub enum MediaFetchFailureReason<ReceiveError> {
    RequestFailed(FailureKind),
    /// Names the field that made the page unusable.
    PageUnusable(&'static str),
    ReceiverFailed(ReceiveError),
}

#[derive(Debug, PartialEq, Eq)]
pub struct MediaFetchFailure<ReceiveError> {
    pub reason: MediaFetchFailureReason<ReceiveError>,
    /// The first id of the window being read; the lowest id for the one-number requests.
    pub failed_window_first_id: MediaId,
    pub pages_read_count: u32,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct CollectedPages {
    pub report: MediaPageReport,
    pub page_count: u32,
    /// A query text that asks for fewer fields answered at least one page.
    pub degraded: bool,
}

pub struct MediaPageFetch<'run> {
    pub pipeline: &'run RequestPipeline,
    pub documents: &'run MediaFetchDocuments,
    pub manifest_endpoint_url: Option<&'run HttpsUrl>,
    pub media_type: MediaType,
    pub page_size: NonZeroU8,
    /// Where the id windows start; an update only asks for ids above the ones it already holds.
    pub first_media_id: MediaId,
    /// Where the id windows end. `None` asks `AniList` for the highest id.
    pub last_media_id: Option<MediaId>,
}

impl MediaPageFetch<'_> {
    /// After a full page the next window starts right after the last id received, otherwise past the asked window.
    ///
    /// # Errors
    /// For a request, page or receiver failure, with where it happened.
    pub fn run<Receiver: MediaPageReceiver>(
        &self,
        receiver: &mut Receiver,
    ) -> Result<CollectedPages, MediaFetchFailure<Receiver::Error>> {
        let highest_media_id = match self.last_media_id {
            Some(media_id) => media_id,
            None => self.request_first_media_number(
                HIGHEST_MEDIA_ID_REQUEST_KIND,
                &self.documents.highest_media_id,
                &self.media_type_variables(),
                read_highest_media_id,
                receiver,
            )?,
        };
        let mut collected = CollectedPages::default();
        let mut window_first_id = self.first_media_id;
        while window_first_id <= highest_media_id {
            let window_last_id = window_first_id
                .saturating_add(MEDIA_ID_WINDOW_SIZE - 1)
                .min(highest_media_id);
            let covered_last_id = self
                .read_window(window_first_id, window_last_id, &mut collected, receiver)
                .map_err(|reason| MediaFetchFailure {
                    reason,
                    failed_window_first_id: window_first_id,
                    pages_read_count: collected.page_count,
                })?;
            let next_first_id = covered_last_id.saturating_add(1);
            receiver.report_window_read(next_first_id.get() - window_first_id.get(), highest_media_id);
            window_first_id = next_first_id;
        }
        Ok(collected)
    }

    /// The newest change `AniList` reports right now, over both media types.
    ///
    /// # Errors
    /// When the request fails or the answer names no usable time.
    pub fn request_latest_change_time<Receiver: MediaPageReceiver>(
        &self,
        receiver: &mut Receiver,
    ) -> Result<u32, MediaFetchFailure<Receiver::Error>> {
        self.request_first_media_number(
            LATEST_CHANGE_REQUEST_KIND,
            &self.documents.latest_change,
            &Map::new(),
            read_latest_change_time,
            receiver,
        )
    }

    fn media_type_variables(&self) -> Map<String, Value> {
        Map::from_iter([(MEDIA_TYPE_VARIABLE.to_owned(), json!(self.media_type))])
    }

    fn send<Receiver: MediaPageReceiver>(
        &self,
        request_kind: &'static str,
        document: &QueryDocument,
        query_variables: &Map<String, Value>,
        receiver: &mut Receiver,
    ) -> Result<Answer, MediaFetchFailureReason<Receiver::Error>> {
        let outcome = self.pipeline.send_request(&PipelineRequest {
            request_kind,
            variant_ladder: &document.variant_ladder,
            query_variables,
            access_token: None,
            manifest_endpoint_url: self.manifest_endpoint_url,
        });
        let error_messages = match &outcome {
            Ok(answer) => &answer.error_messages,
            Err(failure) => &failure.error_messages,
        };
        if !error_messages.is_empty() {
            receiver.log_error_messages(error_messages);
        }
        outcome.map_err(|failure| MediaFetchFailureReason::RequestFailed(failure.kind))
    }

    /// A question answered by one number of the first media.
    fn request_first_media_number<Receiver: MediaPageReceiver, Number>(
        &self,
        request_kind: &'static str,
        document: &QueryDocument,
        query_variables: &Map<String, Value>,
        read_number: fn(&Value) -> Option<Number>,
        receiver: &mut Receiver,
    ) -> Result<Number, MediaFetchFailure<Receiver::Error>> {
        self.send(request_kind, document, query_variables, receiver)
            .and_then(|answer| answered_data(&answer))
            // No number would build an empty catalog over the old one, so it counts as a failure.
            .and_then(|data| read_number(&data).ok_or_else(unusable_media_list))
            .map_err(|reason| MediaFetchFailure {
                reason,
                failed_window_first_id: MediaId::MIN,
                pages_read_count: 0,
            })
    }

    /// Reads the first page of one window and returns the last id it covered.
    fn read_window<Receiver: MediaPageReceiver>(
        &self,
        window_first_id: MediaId,
        window_last_id: MediaId,
        collected: &mut CollectedPages,
        receiver: &mut Receiver,
    ) -> Result<MediaId, MediaFetchFailureReason<Receiver::Error>> {
        let window_media_ids: Vec<u32> = (window_first_id.get()..=window_last_id.get()).collect();
        let mut query_variables = self.media_type_variables();
        query_variables.insert(PAGE_SIZE_VARIABLE.to_owned(), json!(self.page_size));
        query_variables.insert(SORT_VARIABLE.to_owned(), json!(SORT_BY_ID));
        query_variables.insert(MEDIA_IDS_VARIABLE.to_owned(), json!(window_media_ids));
        let answer = self.send(
            MEDIA_PAGE_REQUEST_KIND,
            &self.documents.media_page,
            &query_variables,
            receiver,
        )?;
        let page = adapt_media_page(&answered_data(&answer)?).map_err(MediaFetchFailureReason::PageUnusable)?;
        // A full page counts as "more" even if hasNextPage says no: one extra request costs less than a skipped media.
        let has_more_media = page.has_next_page || page.raw_entry_count >= usize::from(self.page_size.get());
        let covered_last_id = if has_more_media {
            // Without a new id the next request would repeat this one.
            page.received_media_ids
                .iter()
                .copied()
                .max()
                .filter(|&media_id| media_id >= window_first_id)
                .ok_or_else(unusable_media_list)?
        } else {
            window_last_id
        };
        receiver
            .receive_page_entries(page.entries)
            .map_err(MediaFetchFailureReason::ReceiverFailed)?;
        collected.report.merge(&page.report);
        collected.page_count += 1;
        collected.degraded |= answer.is_degraded();
        Ok(covered_last_id)
    }
}

/// The answer lists no media that the fetch can go on with.
pub(super) fn unusable_media_list<ReceiveError>() -> MediaFetchFailureReason<ReceiveError> {
    MediaFetchFailureReason::PageUnusable(WHOLE_MEDIA_OBJECT_FIELD)
}

fn answered_data<ReceiveError>(answer: &Answer) -> Result<Value, MediaFetchFailureReason<ReceiveError>> {
    serde_json::from_str(answer.data.get()).map_err(|_| MediaFetchFailureReason::PageUnusable(PAGE_FIELD))
}
