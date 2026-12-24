//! One `AniList` answer to the user list query (the web `user_list_chunk_adapter.ts`).
use std::collections::HashSet;

use serde_json::Value;

use super::user_list_entry_reading::read_user_list_entry;
use super::user_list_record::UserListEntry;

pub(super) const COLLECTION_FIELD: &str = "MediaListCollection";
pub(super) const HAS_NEXT_CHUNK_FIELD: &str = "hasNextChunk";
pub(super) const LISTS_FIELD: &str = "lists";
pub(super) const IS_CUSTOM_LIST_FIELD: &str = "isCustomList";
pub(super) const ENTRIES_FIELD: &str = "entries";
pub(super) const USER_FIELD: &str = "user";
pub(super) const UPDATED_AT_FIELD: &str = "updatedAt";

/// What was dropped or could not be read.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct UserListReport {
    pub null_entry_count: usize,
    pub invalid_entry_count: usize,
    /// The first entry of a media id is the one kept.
    pub repeated_media_id_count: usize,
    pub invalid_list_count: usize,
}

#[derive(Debug, PartialEq, Eq)]
pub struct UserListChunk {
    pub has_next_chunk: bool,
    pub user_updated_at: u64,
    pub entries: Vec<UserListEntry>,
    pub report: UserListReport,
}

fn read_list(raw_list: &Value, chunk: &mut UserListChunk) {
    let (Some(is_custom_list), Some(raw_entries)) = (
        raw_list.get(IS_CUSTOM_LIST_FIELD).and_then(Value::as_bool),
        raw_list.get(ENTRIES_FIELD).and_then(Value::as_array),
    ) else {
        chunk.report.invalid_list_count += 1;
        return;
    };
    // A custom list repeats entries of the status lists.
    if is_custom_list {
        return;
    }
    for raw_entry in raw_entries {
        if raw_entry.is_null() {
            chunk.report.null_entry_count += 1;
        } else if let Some(entry) = read_user_list_entry(raw_entry) {
            chunk.entries.push(entry);
        } else {
            chunk.report.invalid_entry_count += 1;
        }
    }
}

/// Keeps the first entry of each media id and counts the others.
pub(super) fn drop_repeated_media(entries: &mut Vec<UserListEntry>, report: &mut UserListReport) {
    let entry_count = entries.len();
    let mut seen_media_ids = HashSet::with_capacity(entry_count);
    entries.retain(|entry| seen_media_ids.insert(entry.media_id));
    report.repeated_media_id_count += entry_count - entries.len();
}

/// # Errors
/// The name of the first chunk level field that is missing or of the wrong kind.
pub fn adapt_user_list_chunk(raw_data: &Value) -> Result<UserListChunk, &'static str> {
    let collection = raw_data
        .get(COLLECTION_FIELD)
        .filter(|collection| collection.is_object())
        .ok_or(COLLECTION_FIELD)?;
    let has_next_chunk = collection
        .get(HAS_NEXT_CHUNK_FIELD)
        .and_then(Value::as_bool)
        .ok_or(HAS_NEXT_CHUNK_FIELD)?;
    let raw_lists = collection
        .get(LISTS_FIELD)
        .and_then(Value::as_array)
        .ok_or(LISTS_FIELD)?;
    let user_updated_at = collection
        .get(USER_FIELD)
        .filter(|user| user.is_object())
        .ok_or(USER_FIELD)?
        .get(UPDATED_AT_FIELD)
        .and_then(Value::as_u64)
        .ok_or(UPDATED_AT_FIELD)?;
    let mut chunk = UserListChunk {
        has_next_chunk,
        user_updated_at,
        entries: Vec::new(),
        report: UserListReport::default(),
    };
    for raw_list in raw_lists {
        read_list(raw_list, &mut chunk);
    }
    drop_repeated_media(&mut chunk.entries, &mut chunk.report);
    Ok(chunk)
}
