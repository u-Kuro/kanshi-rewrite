//! The one way the phone asks `AniList` (architecture.md 17.3). The platform does the HTTP and the sleeping.
mod endpoint_policy;
mod pipeline_constants;
mod query_document;
mod rate_limiter;
mod request_pipeline;
mod response_classifier;
mod transport;

#[cfg(test)]
pub(crate) mod pipeline_test_support;
#[cfg(test)]
mod pipeline_tests;

pub use pipeline_constants::ANILIST_GRAPHQL_URL;
pub use query_document::{QueryDocument, QueryDocumentError, read_query_document};
pub use rate_limiter::RateLimiter;
pub use request_pipeline::{
    Answer, Failure, FailureKind, PipelineRequest, QueryVariant, RequestPipeline, VariantLabel,
};
pub use transport::{Cancelled, Clock, ResponseHeader, Transport, TransportError, TransportRequest, TransportResponse};
