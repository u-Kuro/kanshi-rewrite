//! Whether anything was ever loaded into the catalog.
use rusqlite::Connection;

use super::catalog_tables::MEDIA_ENTRY_TABLE;

/// # Errors
/// The store fails.
pub fn has_media_entries(connection: &Connection) -> Result<bool, rusqlite::Error> {
    let query = format!("SELECT EXISTS (SELECT 1 FROM {MEDIA_ENTRY_TABLE})");
    connection.query_row(&query, [], |row| row.get(0))
}
