//! The rank of every tag of one title.
use std::collections::BTreeMap;

use rusqlite::Connection;

use super::catalog_tables::MEDIA_TAG_TABLE;
use super::media_entry::MediaId;

/// Empty for a title the catalog does not hold.
///
/// # Errors
/// `SQLite` fails, or a stored rank is not a percent.
pub fn read_tag_ranks(connection: &Connection, media_id: MediaId) -> rusqlite::Result<BTreeMap<String, u8>> {
    connection
        .prepare(&format!("SELECT name, rank FROM {MEDIA_TAG_TABLE} WHERE media_id = ?1"))?
        .query_map([media_id], |row| Ok((row.get("name")?, row.get("rank")?)))?
        .collect()
}
