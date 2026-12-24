//! Which entries to ask `AniList` about again, in batches (D72). No timers: the platform does the waiting.
mod entry_refresh_constants;
mod entry_refresh_scheduler;
#[cfg(test)]
mod entry_refresh_scheduler_tests;

pub use entry_refresh_constants::REFRESH_BATCH_IDS_MAX;
pub use entry_refresh_scheduler::{EntryRefreshScheduler, RefreshPriority};
