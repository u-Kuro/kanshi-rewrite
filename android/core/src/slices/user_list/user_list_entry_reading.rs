//! One list entry as `AniList` answers it (`read_user_list_entry_record` of the web app).
use serde::Deserialize;
use serde_json::{Number, Value};

use super::user_list_record::{MediaListStatus, UserListEntry};
use crate::kernel::contracts::PercentScore;
use crate::slices::catalog::MediaId;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawListEntry {
    media: RawListedMedia,
    status: MediaListStatus,
    /// A `Float` in the schema, so it may be written as `85` or `85.0`.
    score: Number,
    progress: u32,
    /// `AniList` leaves this empty for media without volumes.
    progress_volumes: Option<u32>,
}

#[derive(Deserialize)]
struct RawListedMedia {
    id: MediaId,
}

/// A whole number written plainly or with a zero fraction.
#[must_use]
pub fn read_whole_number(number_text: &str) -> Option<u32> {
    let trimmed = number_text.trim();
    let whole_part = trimmed
        .split_once('.')
        .filter(|(_, fraction)| fraction.bytes().all(|digit| digit == b'0'))
        .map_or(trimmed, |(whole_part, _)| whole_part);
    whole_part.parse().ok()
}

#[must_use]
pub fn read_percent_score(number_text: &str) -> Option<PercentScore> {
    let number = u8::try_from(read_whole_number(number_text)?).ok()?;
    PercentScore::try_from(number).ok()
}

/// `None` when the entry cannot be stored.
#[must_use]
pub fn read_user_list_entry(raw_entry: &Value) -> Option<UserListEntry> {
    let entry = RawListEntry::deserialize(raw_entry).ok()?;
    Some(UserListEntry {
        media_id: entry.media.id,
        list_status: entry.status,
        score: read_percent_score(&entry.score.to_string())?,
        progress: entry.progress,
        progress_volumes: entry.progress_volumes.unwrap_or_default(),
    })
}
