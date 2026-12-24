//! The one stored row of the tag collection.
use rusqlite::{Connection, OptionalExtension, params};

use super::catalog_tables::{SINGLE_ROW_ID, TAG_COLLECTION_TABLE};
use super::tag_collection::TagCollection;
use crate::kernel::storage::JsonColumn;

/// A missing or damaged copy reads as absent, so it is fetched again.
///
/// # Errors
/// `SQLite` cannot read the table.
pub fn read_tag_collection(connection: &Connection) -> rusqlite::Result<Option<TagCollection>> {
    let stored = connection
        .query_row(
            &format!("SELECT fetched_at, descriptions FROM {TAG_COLLECTION_TABLE}"),
            [],
            |row| {
                Ok(TagCollection {
                    fetched_at: row.get(0)?,
                    descriptions: row.get::<_, JsonColumn<_>>(1)?.0,
                })
            },
        )
        .optional();
    match stored {
        Err(rusqlite::Error::FromSqlConversionFailure(..)) => Ok(None),
        other => other,
    }
}

/// Replaces the whole copy in one statement, which `SQLite` applies completely or not at all.
///
/// # Errors
/// `SQLite` cannot write the row.
pub fn write_tag_collection(connection: &Connection, collection: &TagCollection) -> rusqlite::Result<()> {
    connection.execute(
        &format!(
            "INSERT OR REPLACE INTO {TAG_COLLECTION_TABLE} (row_id, fetched_at, descriptions) VALUES (?1, ?2, ?3)"
        ),
        params![
            SINGLE_ROW_ID,
            collection.fetched_at,
            JsonColumn(&collection.descriptions)
        ],
    )?;
    Ok(())
}
