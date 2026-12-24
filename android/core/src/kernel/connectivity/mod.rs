//! Tells offline apart from a failing host: our own host first, then well known ones.
mod connectivity_check;
mod connectivity_constants;

pub use connectivity_check::{Connectivity, check_connectivity};
pub use connectivity_constants::{CONNECTIVITY_PROBE_TIMEOUT_MILLISECONDS, PHONE_FALLBACK_PROBE_URLS};
