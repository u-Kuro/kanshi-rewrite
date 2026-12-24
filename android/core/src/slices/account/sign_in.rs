//! Accepts the token of a redirect only while this app waits for one, and only after `AniList` answers a
//! Viewer request made with it. Any other outcome stores nothing.
use std::num::NonZeroU32;
use std::ops::DerefMut;

use rusqlite::Connection;
use serde::Deserialize;
use serde_json::Map;

use super::access_token::{is_sign_in_pending, read_redirect_token};
use super::account_store::{AccountSession, read_pending_sign_in_start, store_session_if_pending};
use crate::kernel::anilist_request::{
    PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::kernel::contracts::NonEmptyText;

const VIEWER_REQUEST_KIND: &str = "viewer_request";

/// Who a token belongs to. An answer also proves that the token works.
///
/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn viewer_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/viewer.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

#[derive(Deserialize)]
struct ViewerAnswer {
    #[serde(rename = "Viewer")]
    viewer: Viewer,
}

#[derive(Deserialize)]
struct Viewer {
    id: NonZeroU32,
    name: NonEmptyText,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignInOutcome {
    SignedIn,
    Ignored,
    Failed,
}

#[derive(Debug)]
pub enum SignInError {
    Store(rusqlite::Error),
    /// The platform could not seal the token.
    Sealing,
}

impl From<rusqlite::Error> for SignInError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Store(error)
    }
}

pub struct SignInCompletion<'run> {
    pub pipeline: &'run RequestPipeline,
    pub document: &'run QueryDocument,
    pub now_ms: i64,
}

impl SignInCompletion<'_> {
    /// The store is locked only around its reads and writes, never while the request runs.
    ///
    /// # Errors
    /// When the store or the sealing fails.
    pub fn complete<Guard: DerefMut<Target = Connection>>(
        &self,
        page_fragment: &str,
        seal_token: impl FnOnce(&str) -> Option<NonEmptyText>,
        mut lock_store: impl FnMut() -> Guard,
    ) -> Result<SignInOutcome, SignInError> {
        let redirect_token = read_redirect_token(page_fragment);
        let started_at_ms = read_pending_sign_in_start(&lock_store())?;
        let now_ms = u64::try_from(self.now_ms).unwrap_or_default();
        let is_awaited = is_sign_in_pending(started_at_ms.and_then(|started| u64::try_from(started).ok()), now_ms);
        let Some(redirect_token) = redirect_token.filter(|_| is_awaited) else {
            return Ok(SignInOutcome::Ignored);
        };
        let outcome = self.pipeline.send_request(&PipelineRequest {
            request_kind: VIEWER_REQUEST_KIND,
            variant_ladder: &self.document.variant_ladder,
            query_variables: &Map::new(),
            access_token: Some(&redirect_token.access_token),
            manifest_endpoint_url: None,
        });
        let Some(viewer) = outcome
            .ok()
            .and_then(|answer| serde_json::from_str::<ViewerAnswer>(answer.data.get()).ok())
            .map(|answer| answer.viewer)
        else {
            return Ok(SignInOutcome::Failed);
        };
        let session = AccountSession {
            sealed_access_token: seal_token(&redirect_token.access_token).ok_or(SignInError::Sealing)?,
            expires_at_ms: redirect_token
                .expires_at_ms
                .and_then(|expiry| i64::try_from(expiry).ok()),
            user_id: viewer.id,
            user_name: viewer.name,
        };
        let is_stored = store_session_if_pending(&mut lock_store(), &session)?;
        Ok(if is_stored {
            SignInOutcome::SignedIn
        } else {
            SignInOutcome::Ignored
        })
    }
}
