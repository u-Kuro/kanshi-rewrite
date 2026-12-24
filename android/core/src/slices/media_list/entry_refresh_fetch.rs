//! Asks for the changing fields of a few entries in one request (the web `entry_refresh_fetch.ts`).
use serde_json::{Map, Value, json};

use crate::kernel::anilist_request::{
    FailureKind, PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::slices::catalog::{
    MEDIA_IDS_VARIABLE, MediaId, MediaRefreshPatch, PAGE_SIZE_VARIABLE, RefreshedMedia, read_media_refresh_page,
};
use crate::slices::user_list::{UserListEntry, read_user_list_entry};

const ENTRY_REFRESH_REQUEST_KIND: &str = "entry_refresh";
const IS_SIGNED_IN_VARIABLE: &str = "isSignedIn";

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn entry_refresh_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/entry_refresh.graphql"),
        &[VariantLabel::CurrentNames, VariantLabel::PreviousNames],
    )
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct RefreshedEntries {
    pub patches: Vec<MediaRefreshPatch>,
    pub list_entries: Vec<UserListEntry>,
    /// Signed in only. An unreadable list entry is in neither list.
    pub unlisted_media_ids: Vec<MediaId>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryRefreshFailure {
    Request(FailureKind),
    UnreadablePage,
}

fn collect_refreshed(answered_media: Vec<RefreshedMedia<'_>>) -> RefreshedEntries {
    let mut refreshed = RefreshedEntries::default();
    for media in answered_media {
        match media.raw_list_entry {
            Some(Value::Null) => refreshed.unlisted_media_ids.push(media.patch.media_id),
            Some(raw_entry) => refreshed.list_entries.extend(read_user_list_entry(raw_entry)),
            None => {}
        }
        refreshed.patches.push(media.patch);
    }
    refreshed
}

/// `media_ids` is at most one page: the scheduler's batch cap. Without a token the list entry is
/// not asked for.
///
/// # Errors
/// The request failed or its answer is not a page; nothing is to be written then.
pub fn fetch_entry_refresh(
    pipeline: &RequestPipeline,
    document: &QueryDocument,
    media_ids: &[u32],
    access_token: Option<&str>,
) -> Result<RefreshedEntries, EntryRefreshFailure> {
    let query_variables: Map<String, Value> = [
        (MEDIA_IDS_VARIABLE, json!(media_ids)),
        (PAGE_SIZE_VARIABLE, json!(media_ids.len())),
        (IS_SIGNED_IN_VARIABLE, json!(access_token.is_some())),
    ]
    .into_iter()
    .map(|(name, value)| (name.to_owned(), value))
    .collect();
    let answer = pipeline
        .send_request(&PipelineRequest {
            request_kind: ENTRY_REFRESH_REQUEST_KIND,
            variant_ladder: &document.variant_ladder,
            query_variables: &query_variables,
            access_token,
            manifest_endpoint_url: None,
        })
        .map_err(|failure| EntryRefreshFailure::Request(failure.kind))?;
    serde_json::from_str::<Value>(answer.data.get())
        .ok()
        .as_ref()
        .and_then(read_media_refresh_page)
        .map(collect_refreshed)
        .ok_or(EntryRefreshFailure::UnreadablePage)
}
