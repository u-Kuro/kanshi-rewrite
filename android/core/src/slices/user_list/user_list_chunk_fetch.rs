//! Reads the anime list, then the manga list, chunk by chunk (the web `user_list_chunk_fetch.ts`).
use serde_json::{Map, Value, json};

use super::user_list_chunk_adapter::{UserListChunk, UserListReport, adapt_user_list_chunk, drop_repeated_media};
use super::user_list_record::UserListEntry;
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::anilist_request::{
    FailureKind, PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::kernel::contracts::NonEmptyText;

const USER_LIST_REQUEST_KIND: &str = "user_list_chunk_request";
pub(super) const USER_NAME_VARIABLE: &str = "userName";
pub(super) const MEDIA_TYPE_VARIABLE: &str = "mediaType";
pub(super) const CHUNK_VARIABLE: &str = "chunk";
pub(super) const PER_CHUNK_VARIABLE: &str = "perChunk";
const FIRST_CHUNK_NUMBER: u32 = 1;
/// `AniList` allows no more for `MediaListCollection`.
pub(super) const MAXIMUM_ENTRIES_PER_CHUNK: u32 = 500;

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn user_list_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/user_list.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

#[derive(Clone, Copy)]
pub struct UserListRequest<'request> {
    pub pipeline: &'request RequestPipeline,
    pub document: &'request QueryDocument,
    pub username: &'request NonEmptyText,
    /// Lowered to what `AniList` allows.
    pub entries_per_chunk: u32,
    /// The token of a signed-in person reading their own lists, so private entries are included.
    pub access_token: Option<&'request str>,
}

/// Both lists were read.
#[derive(Debug, Default)]
pub struct FetchedUserList {
    pub entries: Vec<UserListEntry>,
    pub report: UserListReport,
    pub chunk_count: u32,
    /// A query text that asks for fewer fields answered some chunk.
    pub degraded: bool,
    /// The one of the first anime chunk, so a list that changes during the fetch looks changed at
    /// the next check.
    pub user_updated_at: u64,
    /// `AniList` refused the token, so only public entries were read; ask for a new sign-in.
    pub is_token_refused: bool,
    /// Messages of partial answers; redact tokens before logging them.
    pub error_messages: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UserListFailureReason {
    Request(FailureKind),
    /// The named field made the chunk unreadable.
    UnusableChunk(&'static str),
}

#[derive(Debug)]
pub struct UserListFetchFailure {
    pub reason: UserListFailureReason,
    pub media_type: MediaType,
    pub chunk_number: u32,
    /// Chunks of the failed media type read before the failure.
    pub chunks_read_count: u32,
    pub error_messages: Vec<String>,
}

struct ChunkAnswer {
    chunk: UserListChunk,
    degraded: bool,
    error_messages: Vec<String>,
}

fn read_chunk(
    request: &UserListRequest<'_>,
    media_type: MediaType,
    chunk_number: u32,
) -> Result<ChunkAnswer, (UserListFailureReason, Vec<String>)> {
    let query_variables: Map<String, Value> = [
        (USER_NAME_VARIABLE, json!(request.username.as_str())),
        (MEDIA_TYPE_VARIABLE, json!(media_type)),
        (CHUNK_VARIABLE, json!(chunk_number)),
        (
            PER_CHUNK_VARIABLE,
            json!(request.entries_per_chunk.min(MAXIMUM_ENTRIES_PER_CHUNK)),
        ),
    ]
    .into_iter()
    .map(|(name, value)| (name.to_owned(), value))
    .collect();
    let answer = request
        .pipeline
        .send_request(&PipelineRequest {
            request_kind: USER_LIST_REQUEST_KIND,
            variant_ladder: &request.document.variant_ladder,
            query_variables: &query_variables,
            access_token: request.access_token,
            manifest_endpoint_url: None,
        })
        .map_err(|failure| (UserListFailureReason::Request(failure.kind), failure.error_messages))?;
    let degraded = answer.is_degraded();
    let raw_data: Value = serde_json::from_str(answer.data.get()).unwrap_or_default();
    match adapt_user_list_chunk(&raw_data) {
        Ok(chunk) => Ok(ChunkAnswer {
            chunk,
            degraded,
            error_messages: answer.error_messages,
        }),
        Err(field) => Err((UserListFailureReason::UnusableChunk(field), answer.error_messages)),
    }
}

fn fetch_media_type(
    request: &UserListRequest<'_>,
    media_type: MediaType,
    fetched: &mut FetchedUserList,
) -> Result<(), UserListFetchFailure> {
    let mut chunk_number = FIRST_CHUNK_NUMBER;
    let first_entry_index = fetched.entries.len();
    loop {
        let answer =
            read_chunk(request, media_type, chunk_number).map_err(|(reason, error_messages)| UserListFetchFailure {
                reason,
                media_type,
                chunk_number,
                chunks_read_count: chunk_number - FIRST_CHUNK_NUMBER,
                error_messages,
            })?;
        if fetched.chunk_count == 0 {
            fetched.user_updated_at = answer.chunk.user_updated_at;
        }
        fetched.chunk_count += 1;
        fetched.degraded |= answer.degraded;
        fetched.error_messages.extend(answer.error_messages);
        fetched.entries.extend(answer.chunk.entries);
        let report = answer.chunk.report;
        fetched.report.null_entry_count += report.null_entry_count;
        fetched.report.invalid_entry_count += report.invalid_entry_count;
        fetched.report.repeated_media_id_count += report.repeated_media_id_count;
        fetched.report.invalid_list_count += report.invalid_list_count;
        if !answer.chunk.has_next_chunk {
            // An entry that moved between chunks while they were read must not be stored twice.
            let mut media_type_entries = fetched.entries.split_off(first_entry_index);
            drop_repeated_media(&mut media_type_entries, &mut fetched.report);
            fetched.entries.append(&mut media_type_entries);
            return Ok(());
        }
        chunk_number += 1;
    }
}

fn fetch_both_media_types(request: &UserListRequest<'_>) -> Result<FetchedUserList, UserListFetchFailure> {
    let mut fetched = FetchedUserList::default();
    for media_type in [MediaType::Anime, MediaType::Manga] {
        fetch_media_type(request, media_type, &mut fetched)?;
    }
    Ok(fetched)
}

/// Stops at the first failure. When `AniList` refuses the token, both lists are read again without
/// it, so public entries keep updating.
///
/// # Errors
/// A request failed or a chunk is unreadable; nothing is to be written then.
pub fn fetch_user_list(request: &UserListRequest<'_>) -> Result<FetchedUserList, UserListFetchFailure> {
    let refused = UserListFailureReason::Request(FailureKind::AuthenticationFailed);
    match fetch_both_media_types(request) {
        Err(failure) if request.access_token.is_some() && failure.reason == refused => {
            let public_request = UserListRequest {
                access_token: None,
                ..*request
            };
            let mut fetched = fetch_both_media_types(&public_request)?;
            fetched.is_token_refused = true;
            Ok(fetched)
        }
        outcome => outcome,
    }
}
