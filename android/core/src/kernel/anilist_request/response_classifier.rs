//! Decides what an answer from `AniList` means for the caller (architecture.md 17.3).
use serde::Deserialize;
use serde_json::value::RawValue;

use super::pipeline_constants::{
    AUTHENTICATION_MESSAGE_FRAGMENTS, ERROR_MESSAGE_SEPARATOR, HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_FIRST_SERVER_ERROR,
    HTTP_STATUS_FORBIDDEN, HTTP_STATUS_LAST_SERVER_ERROR, HTTP_STATUS_OK, HTTP_STATUS_TOO_MANY_REQUESTS,
    HTTP_STATUS_UNAUTHORIZED, IP_BLOCK_REQUIRED_FRAGMENTS, VARIANT_REJECTION_MESSAGE_FRAGMENTS,
};

/// Unknown keys are ignored: answers are read at the border.
#[derive(Deserialize)]
struct Envelope {
    data: Option<Box<RawValue>>,
    errors: Option<Vec<ReportedError>>,
}

#[derive(Deserialize)]
struct ReportedError {
    message: Option<String>,
}

pub(super) enum ResponseClass {
    /// The raw GraphQL data member; the slice that asked reads it.
    Data(Box<RawValue>),
    VariantRejected,
    RateLimited,
    AuthenticationFailed,
    Outage,
    IpBlocked,
    Unexpected,
}

pub(super) struct ClassifiedResponse {
    pub class: ResponseClass,
    pub error_messages: Vec<String>,
}

pub(super) fn classify_response(status: u16, body_text: &str) -> ClassifiedResponse {
    if status == HTTP_STATUS_TOO_MANY_REQUESTS {
        return ClassifiedResponse {
            class: ResponseClass::RateLimited,
            error_messages: Vec::new(),
        };
    }
    let mut envelope: Option<Envelope> = serde_json::from_str(body_text).ok();
    let error_messages: Vec<String> = envelope
        .as_mut()
        .and_then(|answer| answer.errors.take())
        .unwrap_or_default()
        .into_iter()
        .filter_map(|reported| reported.message)
        .collect();
    // The messages of a JSON answer, or the raw text of anything else.
    let message_text = match envelope {
        Some(_) => error_messages.join(ERROR_MESSAGE_SEPARATOR),
        None => body_text.to_owned(),
    }
    .to_lowercase();
    ClassifiedResponse {
        class: classify_readable_answer(status, envelope, &message_text),
        error_messages,
    }
}

/// The IP block and the token message come first: `AniList` sends the token message with status 400.
fn classify_readable_answer(status: u16, envelope: Option<Envelope>, message_text: &str) -> ResponseClass {
    let mentions = |fragment: &&str| message_text.contains(*fragment);
    if IP_BLOCK_REQUIRED_FRAGMENTS.iter().all(mentions) {
        return ResponseClass::IpBlocked;
    }
    if status == HTTP_STATUS_UNAUTHORIZED || AUTHENTICATION_MESSAGE_FRAGMENTS.iter().any(mentions) {
        return ResponseClass::AuthenticationFailed;
    }
    let is_outage_status = status == HTTP_STATUS_FORBIDDEN
        || (HTTP_STATUS_FIRST_SERVER_ERROR..=HTTP_STATUS_LAST_SERVER_ERROR).contains(&status);
    let Some(answer) = envelope.filter(|_| !is_outage_status) else {
        return ResponseClass::Outage;
    };
    match answer.data {
        Some(data) if status == HTTP_STATUS_OK => ResponseClass::Data(data),
        _ if status == HTTP_STATUS_BAD_REQUEST || VARIANT_REJECTION_MESSAGE_FRAGMENTS.iter().any(mentions) => {
            ResponseClass::VariantRejected
        }
        _ => ResponseClass::Unexpected,
    }
}
