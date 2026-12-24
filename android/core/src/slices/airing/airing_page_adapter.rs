//! The tolerant border for the answer of `contracts/anilist/airing_schedules.graphql`.
use std::num::NonZeroU32;

use serde::Deserialize;
use serde_json::value::RawValue;

use super::airing_record::AiringScheduleRecord;
use crate::slices::catalog::MediaId;

pub(super) struct AiringPage {
    pub records: Vec<AiringScheduleRecord>,
    /// Rows the answer held, readable or not, because a full page means there may be more.
    pub raw_row_count: usize,
    pub has_next_page: bool,
}

#[derive(Deserialize)]
struct RawAnswer<'answer> {
    #[serde(rename = "Page", borrow)]
    page: RawPage<'answer>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPage<'answer> {
    page_info: RawPageInfo,
    #[serde(borrow)]
    airing_schedules: Vec<&'answer RawValue>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPageInfo {
    has_next_page: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawRow {
    id: NonZeroU32,
    media_id: MediaId,
    episode: u32,
    airing_at: NonZeroU32,
}

fn read_record(raw_row: &RawValue) -> Option<AiringScheduleRecord> {
    let row: RawRow = serde_json::from_str(raw_row.get()).ok()?;
    Some(AiringScheduleRecord {
        schedule_id: row.id,
        media_id: row.media_id,
        episode: row.episode,
        airing_at_seconds: row.airing_at,
    })
}

/// `None` when the answer is not a page of schedules at all; a single unreadable row is only left out.
pub(super) fn adapt_airing_page(data: &RawValue) -> Option<AiringPage> {
    let answer: RawAnswer<'_> = serde_json::from_str(data.get()).ok()?;
    let raw_rows = answer.page.airing_schedules;
    Some(AiringPage {
        records: raw_rows.iter().filter_map(|raw_row| read_record(raw_row)).collect(),
        raw_row_count: raw_rows.len(),
        has_next_page: answer.page.page_info.has_next_page,
    })
}
