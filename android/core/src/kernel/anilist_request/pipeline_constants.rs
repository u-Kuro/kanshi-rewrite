//! The numbers and texts of the request rules, equal to the web ones (architecture.md 17.3).
use std::num::NonZeroU32;

pub(super) use crate::kernel::time_constants::{MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_SECOND};

pub const ANILIST_GRAPHQL_URL: &str = "https://graphql.anilist.co";

/// First guess before any answer: the degraded limit in the `AniList` docs. UNVERIFIED until a live answer.
pub(super) const INITIAL_REQUESTS_PER_MINUTE: NonZeroU32 = match NonZeroU32::new(30) {
    Some(requests) => requests,
    None => NonZeroU32::MIN,
};
/// Used when a blocking answer has no usable header.
pub(super) const FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS: u64 = MILLISECONDS_PER_MINUTE;
/// Stops a wrong device clock from turning the reset header into hours. `Retry-After` is never capped.
pub(super) const MAXIMUM_RESET_WAIT_MILLISECONDS: u64 = 5 * MILLISECONDS_PER_MINUTE;

pub(super) const HEADER_RATE_LIMIT_LIMIT: &str = "X-RateLimit-Limit";
pub(super) const HEADER_RATE_LIMIT_REMAINING: &str = "X-RateLimit-Remaining";
pub(super) const HEADER_RATE_LIMIT_RESET: &str = "X-RateLimit-Reset";
pub(super) const HEADER_RETRY_AFTER: &str = "Retry-After";

pub(super) const HTTP_STATUS_OK: u16 = 200;
pub(super) const HTTP_STATUS_BAD_REQUEST: u16 = 400;
pub(super) const HTTP_STATUS_UNAUTHORIZED: u16 = 401;
pub(super) const HTTP_STATUS_FORBIDDEN: u16 = 403;
pub(super) const HTTP_STATUS_TOO_MANY_REQUESTS: u16 = 429;
pub(super) const HTTP_STATUS_FIRST_SERVER_ERROR: u16 = 500;
pub(super) const HTTP_STATUS_LAST_SERVER_ERROR: u16 = 599;

/* UNVERIFIED wording, lower case: check against a live answer. */
pub(super) const AUTHENTICATION_MESSAGE_FRAGMENTS: [&str; 1] = ["invalid token"];
pub(super) const IP_BLOCK_REQUIRED_FRAGMENTS: [&str; 2] = ["ip address", "blocked"];
pub(super) const VARIANT_REJECTION_MESSAGE_FRAGMENTS: [&str; 3] =
    ["cannot query field", "unknown argument", "unknown type"];
pub(super) const ERROR_MESSAGE_SEPARATOR: &str = "\n";

pub(super) const OUTAGE_BACKOFF_FIRST_MILLISECONDS: u64 = 2 * MILLISECONDS_PER_SECOND;
pub(super) const OUTAGE_BACKOFF_GROWTH_FACTOR: u64 = 2;
pub(super) const OUTAGE_BACKOFF_CAP_MILLISECONDS: u64 = MILLISECONDS_PER_MINUTE;
/// 2+4+8+16+32 = 62 s, which outlasts the 60 s window of a 429 that arrives as a bare network failure.
pub(super) const MAXIMUM_OUTAGE_RETRIES: u32 = 5;
/// A 429 waits inside the limiter; this number only stops a loop that never ends.
pub(super) const MAXIMUM_RATE_LIMITED_RETRIES: u32 = 3;
