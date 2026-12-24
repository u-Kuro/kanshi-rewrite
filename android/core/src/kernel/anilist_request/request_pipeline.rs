//! Sends one request through the limiter, the query variant ladder and the retry rules.
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use serde_json::value::RawValue;
use serde_json::{Map, Value, json};

use super::endpoint_policy::resolve_endpoint_url;
use super::pipeline_constants::{
    MAXIMUM_OUTAGE_RETRIES, MAXIMUM_RATE_LIMITED_RETRIES, OUTAGE_BACKOFF_CAP_MILLISECONDS,
    OUTAGE_BACKOFF_FIRST_MILLISECONDS, OUTAGE_BACKOFF_GROWTH_FACTOR,
};
use super::rate_limiter::RateLimiter;
use super::response_classifier::{ClassifiedResponse, ResponseClass, classify_response};
use super::transport::{Cancelled, Clock, Transport, TransportError, TransportRequest};
use crate::kernel::contracts::{HttpsUrl, NonEmptyList};
use crate::kernel::locking::lock_ignoring_poison;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VariantLabel {
    CurrentNames,
    PreviousNames,
    Essential,
}

/// One query text of a request kind (architecture.md 17.2).
pub struct QueryVariant {
    pub label: VariantLabel,
    pub query_text: String,
}

pub struct PipelineRequest<'request> {
    /// Names the request kind, so its winning variant is remembered for the rest of the run.
    pub request_kind: &'static str,
    /// Tried in order. Only a refused query text moves on to the next one.
    pub variant_ladder: &'request NonEmptyList<QueryVariant>,
    pub query_variables: &'request Map<String, Value>,
    pub access_token: Option<&'request str>,
    pub manifest_endpoint_url: Option<&'request HttpsUrl>,
}

#[derive(Debug)]
pub struct Answer {
    /// The raw GraphQL data member.
    pub data: Box<RawValue>,
    /// Messages of a partial answer; redact tokens before logging them.
    pub error_messages: Vec<String>,
    pub variant_label: VariantLabel,
    pub attempt_count: u32,
}

impl Answer {
    /// The essential text asks for fewer fields, so such an answer overwrites only those.
    #[must_use]
    pub fn is_degraded(&self) -> bool {
        self.variant_label == VariantLabel::Essential
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FailureKind {
    AuthenticationFailed,
    IpBlocked,
    Unexpected,
    AllVariantsRejected,
    OutageRetriesExhausted,
    RateLimitRetriesExhausted,
    Cancelled,
}

#[derive(Debug)]
pub struct Failure {
    pub kind: FailureKind,
    pub error_messages: Vec<String>,
    pub attempt_count: u32,
}

/// Why the attempts stopped without data.
struct Stop {
    kind: FailureKind,
    error_messages: Vec<String>,
}

impl From<Cancelled> for Stop {
    fn from(_: Cancelled) -> Self {
        Self {
            kind: FailureKind::Cancelled,
            error_messages: Vec::new(),
        }
    }
}

#[derive(Default)]
struct Progress {
    variant_index: usize,
    outage_retry_count: u32,
    rate_limited_retry_count: u32,
    attempt_count: u32,
}

/// One per run: its transport and clock carry the run's cancellation. The limiter is shared.
pub struct RequestPipeline {
    limiter: Arc<RateLimiter>,
    transport: Arc<dyn Transport>,
    clock: Arc<dyn Clock>,
    winning_variant_indexes: Mutex<HashMap<&'static str, usize>>,
}

impl RequestPipeline {
    #[must_use]
    pub fn new(limiter: Arc<RateLimiter>, transport: Arc<dyn Transport>, clock: Arc<dyn Clock>) -> Self {
        Self {
            limiter,
            transport,
            clock,
            winning_variant_indexes: Mutex::default(),
        }
    }

    /// # Errors
    /// A `Failure` for every way of ending without data, cancellation included.
    pub fn send_request(&self, request: &PipelineRequest<'_>) -> Result<Answer, Failure> {
        let ladder = request.variant_ladder.as_slice();
        let remembered_index = lock_ignoring_poison(&self.winning_variant_indexes)
            .get(request.request_kind)
            .copied()
            .unwrap_or_default();
        let mut progress = Progress {
            variant_index: remembered_index.min(ladder.len() - 1),
            ..Progress::default()
        };
        match self.run_until_finished(request, &mut progress) {
            Ok((data, error_messages)) => {
                lock_ignoring_poison(&self.winning_variant_indexes)
                    .insert(request.request_kind, progress.variant_index);
                Ok(Answer {
                    data,
                    error_messages,
                    variant_label: ladder[progress.variant_index].label,
                    attempt_count: progress.attempt_count,
                })
            }
            Err(stop) => Err(Failure {
                kind: stop.kind,
                error_messages: stop.error_messages,
                attempt_count: progress.attempt_count,
            }),
        }
    }

    fn run_until_finished(
        &self,
        request: &PipelineRequest<'_>,
        progress: &mut Progress,
    ) -> Result<(Box<RawValue>, Vec<String>), Stop> {
        let ladder = request.variant_ladder.as_slice();
        loop {
            let classified = self.send_attempt(request, progress)?;
            let kind = match classified.class {
                ResponseClass::Data(data) => return Ok((data, classified.error_messages)),
                ResponseClass::VariantRejected => {
                    if progress.variant_index + 1 < ladder.len() {
                        progress.variant_index += 1;
                        continue;
                    }
                    FailureKind::AllVariantsRejected
                }
                // The wait itself happens in the limiter, which has read the answer headers.
                ResponseClass::RateLimited => {
                    progress.rate_limited_retry_count += 1;
                    if progress.rate_limited_retry_count <= MAXIMUM_RATE_LIMITED_RETRIES {
                        continue;
                    }
                    FailureKind::RateLimitRetriesExhausted
                }
                ResponseClass::Outage => {
                    progress.outage_retry_count += 1;
                    if progress.outage_retry_count <= MAXIMUM_OUTAGE_RETRIES {
                        self.clock
                            .sleep_milliseconds(outage_backoff_milliseconds(progress.outage_retry_count))?;
                        continue;
                    }
                    FailureKind::OutageRetriesExhausted
                }
                ResponseClass::AuthenticationFailed => FailureKind::AuthenticationFailed,
                ResponseClass::IpBlocked => FailureKind::IpBlocked,
                ResponseClass::Unexpected => FailureKind::Unexpected,
            };
            return Err(Stop {
                kind,
                error_messages: classified.error_messages,
            });
        }
    }

    fn send_attempt(
        &self,
        request: &PipelineRequest<'_>,
        progress: &mut Progress,
    ) -> Result<ClassifiedResponse, Cancelled> {
        self.limiter.wait_for_turn(self.clock.as_ref())?;
        progress.attempt_count += 1;
        let variant = &request.variant_ladder.as_slice()[progress.variant_index];
        let transport_request = TransportRequest {
            url: resolve_endpoint_url(request.manifest_endpoint_url, request.access_token.is_some()).to_owned(),
            body_text: json!({ "query": variant.query_text, "variables": request.query_variables }).to_string(),
            access_token: request.access_token.map(str::to_owned),
        };
        match self.transport.send(&transport_request) {
            Ok(response) => {
                self.limiter.note_response(&response, self.clock.now_milliseconds());
                Ok(classify_response(response.status, &response.body_text))
            }
            // No answer at all is an outage, never a reason to leave a query text.
            Err(TransportError::Unreachable(message)) => Ok(ClassifiedResponse {
                class: ResponseClass::Outage,
                error_messages: vec![message],
            }),
            Err(TransportError::Cancelled) => Err(Cancelled),
        }
    }
}

/// Wait before outage retry number `retry_number` (1 for the first): it doubles and stops at the cap.
pub(super) fn outage_backoff_milliseconds(retry_number: u32) -> u64 {
    OUTAGE_BACKOFF_GROWTH_FACTOR
        .saturating_pow(retry_number - 1)
        .saturating_mul(OUTAGE_BACKOFF_FIRST_MILLISECONDS)
        .min(OUTAGE_BACKOFF_CAP_MILLISECONDS)
}
