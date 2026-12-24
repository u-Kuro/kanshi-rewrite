//! Asks only when the user's data last changed, so the whole list is read only after a change
//! (the web `user_update_check.ts`).
use serde_json::{Map, Value};

use super::user_list_chunk_adapter::UPDATED_AT_FIELD;
use super::user_list_chunk_fetch::USER_NAME_VARIABLE;
use crate::kernel::anilist_request::{
    FailureKind, PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};
use crate::kernel::contracts::NonEmptyText;

const USER_UPDATE_CHECK_REQUEST_KIND: &str = "user_update_check_request";
const ANSWERED_USER_FIELD: &str = "User";

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn user_updated_at_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/user_updated_at.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

/// After a failure the caller keeps the stored list and asks again at its next trigger.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UserUpdateCheck {
    /// The new `User.updatedAt` value.
    Changed(u64),
    Unchanged,
    UserMissing,
    RequestFailed(FailureKind),
    UnreadableAnswer,
}

fn read_answer(raw_data: &Value, stored_user_updated_at: u64) -> UserUpdateCheck {
    let Some(user) = raw_data.get(ANSWERED_USER_FIELD) else {
        return UserUpdateCheck::UnreadableAnswer;
    };
    if user.is_null() {
        return UserUpdateCheck::UserMissing;
    }
    match user.get(UPDATED_AT_FIELD).and_then(Value::as_u64) {
        Some(answered) if answered == stored_user_updated_at => UserUpdateCheck::Unchanged,
        Some(answered) => UserUpdateCheck::Changed(answered),
        None => UserUpdateCheck::UnreadableAnswer,
    }
}

#[must_use]
pub fn check_user_update(
    pipeline: &RequestPipeline,
    document: &QueryDocument,
    username: &NonEmptyText,
    stored_user_updated_at: u64,
) -> UserUpdateCheck {
    let query_variables: Map<String, Value> =
        std::iter::once((USER_NAME_VARIABLE.to_owned(), Value::from(username.as_str()))).collect();
    let answer = pipeline.send_request(&PipelineRequest {
        request_kind: USER_UPDATE_CHECK_REQUEST_KIND,
        variant_ladder: &document.variant_ladder,
        query_variables: &query_variables,
        access_token: None,
        manifest_endpoint_url: None,
    });
    match answer {
        Ok(answer) => read_answer(
            &serde_json::from_str(answer.data.get()).unwrap_or_default(),
            stored_user_updated_at,
        ),
        Err(failure) => UserUpdateCheck::RequestFailed(failure.kind),
    }
}
