//! Every change of the categories is one write transaction.
use std::collections::BTreeSet;
use std::fmt;

use rusqlite::{Connection, ToSql, Transaction, params};

use super::category_record::{
    CategoryCopiedFields, CategoryId, CategoryName, CategoryRecord, HiddenMediaMode, HiddenSnapshot,
    HiddenSnapshotEntry,
};
use crate::kernel::media_list_choices::{MediaFilterRecord, MediaSortChoice};
use crate::kernel::storage::{JsonColumn, run_write_transaction};
use crate::slices::catalog::MediaId;

const MINIMUM_CATEGORY_COUNT: usize = 1;

#[derive(Debug)]
pub enum CategoryStoreError {
    Database(rusqlite::Error),
    UnknownCategory,
    DuplicateCategory,
    LastCategory,
    ReorderMismatch,
}

impl fmt::Display for CategoryStoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Database(error) => write!(formatter, "The store failed: {error}"),
            Self::UnknownCategory => formatter.write_str("The category does not exist"),
            Self::DuplicateCategory => formatter.write_str("A category with this id exists already"),
            Self::LastCategory => formatter.write_str("The last remaining category cannot be deleted"),
            Self::ReorderMismatch => {
                formatter.write_str("The new order must list exactly the stored category ids, each once")
            }
        }
    }
}

impl std::error::Error for CategoryStoreError {}

impl From<rusqlite::Error> for CategoryStoreError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Database(error)
    }
}

type StoreResult<Output> = Result<Output, CategoryStoreError>;

fn read_hidden_media_ids(
    transaction: &Transaction<'_>,
    category_id: &CategoryId,
) -> rusqlite::Result<BTreeSet<MediaId>> {
    transaction
        .prepare("SELECT media_id FROM category_hidden_media WHERE category_id = ?1")?
        .query_map([category_id], |row| row.get(0))?
        .collect()
}

/// Every category in its order, read inside the caller's transaction.
///
/// # Errors
/// The store fails.
pub fn read_category_records(transaction: &Transaction<'_>) -> rusqlite::Result<Vec<CategoryRecord>> {
    let mut statement = transaction.prepare(
        "SELECT category_id, name, position, hidden_media_mode, media_filters, sort_choice FROM category_record
            ORDER BY position, category_id",
    )?;
    let mut records = statement
        .query_map([], |row| {
            Ok(CategoryRecord {
                category_id: row.get(0)?,
                name: row.get(1)?,
                position: row.get(2)?,
                hidden_media_mode: row.get(3)?,
                media_filters: row
                    .get::<_, Option<JsonColumn<MediaFilterRecord>>>(4)?
                    .map(|column| Box::new(column.0)),
                sort_choice: row
                    .get::<_, Option<JsonColumn<MediaSortChoice>>>(5)?
                    .map(|column| column.0),
                hidden_media_ids: BTreeSet::new(),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for record in &mut records {
        record.hidden_media_ids = read_hidden_media_ids(transaction, &record.category_id)?;
    }
    Ok(records)
}

fn category_exists(transaction: &Transaction<'_>, category_id: &CategoryId) -> rusqlite::Result<bool> {
    transaction.query_row(
        "SELECT EXISTS (SELECT 1 FROM category_record WHERE category_id = ?1)",
        [category_id],
        |row| row.get(0),
    )
}

fn append_record(
    transaction: &Transaction<'_>,
    category_id: &CategoryId,
    name: &CategoryName,
    copied_fields: &CategoryCopiedFields,
) -> rusqlite::Result<()> {
    transaction.execute(
        "INSERT INTO category_record (category_id, name, position, hidden_media_mode, media_filters, sort_choice)
            SELECT ?1, ?2, coalesce(max(position) + 1, 0), ?3, ?4, ?5 FROM category_record",
        params![
            category_id,
            name,
            copied_fields.hidden_media_mode,
            copied_fields.media_filters.as_deref().map(JsonColumn),
            copied_fields.sort_choice.map(JsonColumn),
        ],
    )?;
    for media_id in &copied_fields.hidden_media_ids {
        insert_hidden_media(transaction, category_id, *media_id)?;
    }
    Ok(())
}

fn insert_hidden_media(
    transaction: &Transaction<'_>,
    category_id: &CategoryId,
    media_id: MediaId,
) -> rusqlite::Result<usize> {
    transaction.execute(
        "INSERT OR IGNORE INTO category_hidden_media (category_id, media_id) VALUES (?1, ?2)",
        params![category_id, media_id],
    )
}

/// Leaves exactly `records`, with their positions and hidden media, inside the caller's transaction.
///
/// # Errors
/// The store fails.
pub fn replace_category_records(transaction: &Transaction<'_>, records: &[CategoryRecord]) -> rusqlite::Result<()> {
    // The hidden media of a deleted category go with it.
    transaction.execute("DELETE FROM category_record", [])?;
    for record in records {
        transaction.execute(
            "INSERT INTO category_record (category_id, name, position, hidden_media_mode, media_filters, sort_choice)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                record.category_id,
                record.name,
                record.position,
                record.hidden_media_mode,
                record.media_filters.as_deref().map(JsonColumn),
                record.sort_choice.map(JsonColumn),
            ],
        )?;
        for media_id in &record.hidden_media_ids {
            insert_hidden_media(transaction, &record.category_id, *media_id)?;
        }
    }
    Ok(())
}

fn change_existing_category<Output>(
    connection: &mut Connection,
    category_id: &CategoryId,
    work: impl FnOnce(&Transaction<'_>) -> StoreResult<Output>,
) -> StoreResult<Output> {
    run_write_transaction(connection, |transaction| {
        if !category_exists(transaction, category_id)? {
            return Err(CategoryStoreError::UnknownCategory);
        }
        work(transaction)
    })
}

/// `statement` gets the category id as `?1` and `value` as `?2`.
fn execute_for_category(
    connection: &mut Connection,
    category_id: &CategoryId,
    statement: &str,
    value: &dyn ToSql,
) -> StoreResult<()> {
    change_existing_category(connection, category_id, |transaction| {
        transaction.execute(statement, params![category_id, value])?;
        Ok(())
    })
}

/// # Errors
/// The store cannot be read.
pub fn read_category_list(connection: &mut Connection) -> StoreResult<Vec<CategoryRecord>> {
    run_write_transaction(connection, |transaction| Ok(read_category_records(transaction)?))
}

/// Appends after the last position. A copy gets the fields of its source in the same write.
///
/// # Errors
/// The id is taken, or the store fails.
pub fn add_category(
    connection: &mut Connection,
    category_id: &CategoryId,
    name: &CategoryName,
    copied_fields: &CategoryCopiedFields,
) -> StoreResult<()> {
    run_write_transaction(connection, |transaction| {
        if category_exists(transaction, category_id)? {
            return Err(CategoryStoreError::DuplicateCategory);
        }
        append_record(transaction, category_id, name, copied_fields)?;
        Ok(())
    })
}

/// Adds the category only when there is none yet, and returns the list.
///
/// # Errors
/// The store fails.
pub fn ensure_category_list(
    connection: &mut Connection,
    category_id: &CategoryId,
    name: &CategoryName,
) -> StoreResult<Vec<CategoryRecord>> {
    run_write_transaction(connection, |transaction| {
        if read_category_records(transaction)?.len() < MINIMUM_CATEGORY_COUNT {
            append_record(transaction, category_id, name, &CategoryCopiedFields::default())?;
        }
        Ok(read_category_records(transaction)?)
    })
}

/// # Errors
/// Unknown category, or the store fails.
pub fn rename_category(
    connection: &mut Connection,
    category_id: &CategoryId,
    new_name: &CategoryName,
) -> StoreResult<()> {
    execute_for_category(
        connection,
        category_id,
        "UPDATE category_record SET name = ?2 WHERE category_id = ?1",
        new_name,
    )
}

/// # Errors
/// Unknown category, or the store fails.
pub fn set_category_hidden_media_mode(
    connection: &mut Connection,
    category_id: &CategoryId,
    chosen_mode: HiddenMediaMode,
) -> StoreResult<()> {
    execute_for_category(
        connection,
        category_id,
        "UPDATE category_record SET hidden_media_mode = ?2 WHERE category_id = ?1",
        &chosen_mode,
    )
}

/// # Errors
/// Unknown category, or the store fails.
pub fn set_category_media_filters(
    connection: &mut Connection,
    category_id: &CategoryId,
    chosen_filters: &MediaFilterRecord,
) -> StoreResult<()> {
    execute_for_category(
        connection,
        category_id,
        "UPDATE category_record SET media_filters = ?2 WHERE category_id = ?1",
        &JsonColumn(chosen_filters),
    )
}

/// # Errors
/// Unknown category, or the store fails.
pub fn set_category_sort_choice(
    connection: &mut Connection,
    category_id: &CategoryId,
    chosen_sort: MediaSortChoice,
) -> StoreResult<()> {
    execute_for_category(
        connection,
        category_id,
        "UPDATE category_record SET sort_choice = ?2 WHERE category_id = ?1",
        &JsonColumn(chosen_sort),
    )
}

/// # Errors
/// Unknown category, or the store fails.
pub fn hide_media_in_category(
    connection: &mut Connection,
    category_id: &CategoryId,
    media_id: MediaId,
) -> StoreResult<()> {
    change_existing_category(connection, category_id, |transaction| {
        insert_hidden_media(transaction, category_id, media_id)?;
        Ok(())
    })
}

/// # Errors
/// Unknown category, or the store fails.
pub fn show_media_in_category(
    connection: &mut Connection,
    category_id: &CategoryId,
    media_id: MediaId,
) -> StoreResult<()> {
    execute_for_category(
        connection,
        category_id,
        "DELETE FROM category_hidden_media WHERE category_id = ?1 AND media_id = ?2",
        &media_id,
    )
}

/// # Errors
/// Unknown category, the last one, or the store fails.
pub fn delete_category(connection: &mut Connection, category_id: &CategoryId) -> StoreResult<()> {
    change_existing_category(connection, category_id, |transaction| {
        if read_category_records(transaction)?.len() <= MINIMUM_CATEGORY_COUNT {
            return Err(CategoryStoreError::LastCategory);
        }
        transaction.execute("DELETE FROM category_record WHERE category_id = ?1", [category_id])?;
        Ok(())
    })
}

/// # Errors
/// The ids are not exactly the stored ones, or the store fails.
pub fn reorder_categories(connection: &mut Connection, ordered_category_ids: &[CategoryId]) -> StoreResult<()> {
    run_write_transaction(connection, |transaction| {
        let records = read_category_records(transaction)?;
        let stored_ids: BTreeSet<&CategoryId> = records.iter().map(|record| &record.category_id).collect();
        let requested_ids: BTreeSet<&CategoryId> = ordered_category_ids.iter().collect();
        if requested_ids.len() != ordered_category_ids.len() || requested_ids != stored_ids {
            return Err(CategoryStoreError::ReorderMismatch);
        }
        for (position, category_id) in (0_u32..).zip(ordered_category_ids) {
            transaction.execute(
                "UPDATE category_record SET position = ?2 WHERE category_id = ?1",
                params![category_id, position],
            )?;
        }
        Ok(())
    })
}

/// Empties the hidden list of one category and returns what it held.
fn unhide_record(transaction: &Transaction<'_>, category_id: &CategoryId) -> rusqlite::Result<HiddenSnapshotEntry> {
    let hidden_media_ids = read_hidden_media_ids(transaction, category_id)?;
    transaction.execute(
        "DELETE FROM category_hidden_media WHERE category_id = ?1",
        [category_id],
    )?;
    Ok(HiddenSnapshotEntry {
        category_id: category_id.clone(),
        hidden_media_ids,
    })
}

/// # Errors
/// Unknown category, or the store fails.
pub fn unhide_all_in_category(connection: &mut Connection, category_id: &CategoryId) -> StoreResult<HiddenSnapshot> {
    change_existing_category(connection, category_id, |transaction| {
        Ok(vec![unhide_record(transaction, category_id)?])
    })
}

/// # Errors
/// The store fails.
pub fn unhide_everything(connection: &mut Connection) -> StoreResult<HiddenSnapshot> {
    run_write_transaction(connection, |transaction| {
        let snapshot = read_category_records(transaction)?
            .iter()
            .filter(|record| !record.hidden_media_ids.is_empty())
            .map(|record| unhide_record(transaction, &record.category_id))
            .collect::<rusqlite::Result<HiddenSnapshot>>()?;
        Ok(snapshot)
    })
}

/// The undo: adds the snapshot to whatever was hidden since, and skips deleted categories.
///
/// # Errors
/// The store fails.
pub fn restore_hidden_snapshot(connection: &mut Connection, snapshot: &[HiddenSnapshotEntry]) -> StoreResult<()> {
    run_write_transaction(connection, |transaction| {
        for entry in snapshot {
            if !category_exists(transaction, &entry.category_id)? {
                continue;
            }
            for &media_id in &entry.hidden_media_ids {
                insert_hidden_media(transaction, &entry.category_id, media_id)?;
            }
        }
        Ok(())
    })
}
