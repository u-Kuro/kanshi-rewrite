use serde::Deserialize;
use serde_json::{Map, Value, json, value::RawValue};

use super::list_entry_change::ListEntryChange;
use crate::kernel::anilist_request::{
    FailureKind, PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::slices::user_list::{UserListEntry, read_user_list_entry};

const SAVE_LIST_ENTRY_REQUEST_KIND: &str = "save_list_entry_request";

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn save_list_entry_mutation() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/save_list_entry.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

/// The ways a save ends. Only `Saved` changed anything on `AniList` for certain.
#[derive(Debug, PartialEq, Eq)]
pub enum SaveListEntryResult {
    Saved(UserListEntry),
    SignInRequired,
    Rejected(Vec<String>),
    NotSaved,
}

#[derive(Deserialize)]
struct SaveAnswer {
    #[serde(rename = "SaveMediaListEntry")]
    saved_entry: Value,
}

fn read_saved_entry(data: &RawValue) -> Option<UserListEntry> {
    let answer = serde_json::from_str::<SaveAnswer>(data.get()).ok()?;
    read_user_list_entry(&answer.saved_entry)
}

fn build_save_variables(change: &ListEntryChange) -> Map<String, Value> {
    [
        ("mediaId", Some(json!(change.media_id))),
        ("status", change.list_status.map(|status| json!(status))),
        ("scoreRaw", change.score.map(|score| json!(score.get()))),
        ("progress", change.progress.map(|progress| json!(progress))),
        ("progressVolumes", change.progress_volumes.map(|volumes| json!(volumes))),
    ]
    .into_iter()
    .filter_map(|(name, value)| Some((name.to_owned(), value?)))
    .collect()
}

/// Sends one edit; nothing is written locally here.
pub fn save_list_entry(
    pipeline: &RequestPipeline,
    document: &QueryDocument,
    access_token: &str,
    change: &ListEntryChange,
) -> SaveListEntryResult {
    let outcome = pipeline.send_request(&PipelineRequest {
        request_kind: SAVE_LIST_ENTRY_REQUEST_KIND,
        variant_ladder: &document.variant_ladder,
        query_variables: &build_save_variables(change),
        access_token: Some(access_token),
        manifest_endpoint_url: None,
    });
    match outcome {
        Ok(answer) => read_saved_entry(&answer.data).map_or(SaveListEntryResult::NotSaved, SaveListEntryResult::Saved),
        Err(failure) => match failure.kind {
            FailureKind::AuthenticationFailed => SaveListEntryResult::SignInRequired,
            FailureKind::AllVariantsRejected => SaveListEntryResult::Rejected(failure.error_messages),
            _ => SaveListEntryResult::NotSaved,
        },
    }
}
