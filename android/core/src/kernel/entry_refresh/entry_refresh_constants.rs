use crate::kernel::time_constants::MILLISECONDS_PER_MINUTE;

const OPENED_AGE_MINUTES: u64 = 10;
const VISIBLE_AGE_MINUTES: u64 = 360;

pub(super) const REFRESH_OPENED_AGE_MILLISECONDS: u64 = OPENED_AGE_MINUTES * MILLISECONDS_PER_MINUTE;
pub(super) const REFRESH_VISIBLE_AGE_MILLISECONDS: u64 = VISIBLE_AGE_MINUTES * MILLISECONDS_PER_MINUTE;
/// How long an opened entry waits for others to join its request.
pub(super) const REFRESH_OPENED_WINDOW_MILLISECONDS: u64 = 100;
/// How long cards must rest in view, with no scroll movement, before they are asked for.
pub(super) const REFRESH_VISIBLE_DWELL_MILLISECONDS: u64 = 500;
/// `AniList` returns at most this many media per page.
pub const REFRESH_BATCH_IDS_MAX: usize = 50;
/// A rate-limited answer blocks for a minute, so a failed entry is not asked for sooner.
pub(super) const REFRESH_FAILURE_COOL_OFF_MILLISECONDS: u64 = MILLISECONDS_PER_MINUTE;
pub(super) const REFRESH_FAILED_LOG_CODE: &str = "entry_refresh_failed";
