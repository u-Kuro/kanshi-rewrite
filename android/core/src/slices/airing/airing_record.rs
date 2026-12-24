//! Upcoming and aired episodes, as `airing_schedule_record.ts` of the web app.
use std::num::NonZeroU32;

use crate::slices::catalog::MediaId;

/// Several episodes can air at the same second, and a later episode can air before an earlier one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AiringScheduleRecord {
    pub schedule_id: NonZeroU32,
    pub media_id: MediaId,
    pub episode: u32,
    pub airing_at_seconds: NonZeroU32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct StoredAiringRow {
    pub record: AiringScheduleRecord,
    pub fetched_at_ms: u64,
    /// Where the episode was before `AniList` last moved it, or `None` when it never moved.
    pub moved_from_seconds: Option<NonZeroU32>,
}

/// Which upcoming episodes a fetch asks for: those of some media, those before a time, or both.
#[derive(Debug, Clone, Copy, Default)]
pub struct AiringScope<'media> {
    pub media_ids: Option<&'media [MediaId]>,
    pub airing_before_seconds: Option<NonZeroU32>,
}
