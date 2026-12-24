//! Every read sees one consistent list, and every write is one transaction.
use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};

use super::user_list_record::{StoredUserList, UserListEntry, UserListState};
use super::user_list_tables::{USER_LIST_ENTRY_TABLE, USER_LIST_STATE_KEY};
use crate::kernel::storage::run_write_transaction;
use crate::slices::catalog::MediaId;

fn read_state(connection: &Connection) -> rusqlite::Result<Option<UserListState>> {
    connection
        .query_row("SELECT username, user_updated_at FROM user_list_state", [], |row| {
            Ok(UserListState {
                username: row.get(0)?,
                user_updated_at: row.get(1)?,
            })
        })
        .optional()
}

fn entry_of(row: &Row<'_>) -> rusqlite::Result<UserListEntry> {
    Ok(UserListEntry {
        media_id: row.get(0)?,
        list_status: row.get(1)?,
        score: row.get(2)?,
        progress: row.get(3)?,
        progress_volumes: row.get(4)?,
    })
}

fn insert_entry(connection: &Connection, entry: &UserListEntry) -> rusqlite::Result<()> {
    connection
        .prepare(&format!(
            "INSERT INTO {USER_LIST_ENTRY_TABLE} (media_id, list_status, score, progress, progress_volumes)
                VALUES (?1, ?2, ?3, ?4, ?5)"
        ))?
        .execute(params![
            entry.media_id,
            entry.list_status,
            entry.score,
            entry.progress,
            entry.progress_volumes
        ])?;
    Ok(())
}

/// The state and the entries in media id order.
///
/// # Errors
/// The store fails, or one record is corrupt.
pub fn read_user_list(connection: &mut Connection) -> rusqlite::Result<StoredUserList> {
    let transaction = connection.transaction()?;
    let state = read_state(&transaction)?;
    let entries = transaction
        .prepare(&format!(
            "SELECT media_id, list_status, score, progress, progress_volumes FROM {USER_LIST_ENTRY_TABLE}
                ORDER BY media_id"
        ))?
        .query_map([], entry_of)?
        .collect::<rusqlite::Result<_>>()?;
    Ok(StoredUserList { state, entries })
}

/// The old entries go and the new state and entries are written, or nothing changes.
///
/// # Errors
/// The store fails, or one media id is in the entries twice.
pub fn replace_user_list(
    connection: &mut Connection,
    state: &UserListState,
    entries: &[UserListEntry],
) -> rusqlite::Result<()> {
    run_write_transaction(connection, |transaction| {
        transaction.execute(&format!("DELETE FROM {USER_LIST_ENTRY_TABLE}"), [])?;
        transaction.execute(
            "INSERT OR REPLACE INTO user_list_state (state_key, username, user_updated_at) VALUES (?1, ?2, ?3)",
            params![USER_LIST_STATE_KEY, state.username, state.user_updated_at],
        )?;
        entries.iter().try_for_each(|entry| insert_entry(transaction, entry))
    })
}

fn delete_entry(connection: &Connection, media_id: MediaId) -> rusqlite::Result<()> {
    let delete = format!("DELETE FROM {USER_LIST_ENTRY_TABLE} WHERE media_id = ?1");
    connection.prepare(&delete)?.execute([media_id])?;
    Ok(())
}

/// Changes to some entries of the stored list, for a write that is part of a wider transaction.
#[derive(Debug, Clone, Copy)]
pub struct UserListChanges<'changes> {
    /// Nothing is written unless the stored list is this user's. `None` accepts whichever list is stored.
    pub expected_username: Option<&'changes str>,
    pub entries: &'changes [UserListEntry],
    pub removed_media_ids: &'changes [MediaId],
}

/// Call inside a write transaction. False means nothing was written.
///
/// # Errors
/// The store fails.
pub fn apply_user_list_changes_in(
    transaction: &Transaction<'_>,
    changes: &UserListChanges<'_>,
) -> rusqlite::Result<bool> {
    let Some(state) = read_state(transaction)? else {
        return Ok(false);
    };
    if changes
        .expected_username
        .is_some_and(|expected_username| state.username.as_str() != expected_username)
    {
        return Ok(false);
    }
    for entry in changes.entries {
        delete_entry(transaction, entry.media_id)?;
        insert_entry(transaction, entry)?;
    }
    for &media_id in changes.removed_media_ids {
        delete_entry(transaction, media_id)?;
    }
    Ok(true)
}

/// Writes one entry over the stored entry of the same media. False means no list is stored and nothing was
/// written, so one entry never stands in for a whole list.
///
/// # Errors
/// The store fails.
pub fn put_user_list_entry(connection: &mut Connection, entry: &UserListEntry) -> rusqlite::Result<bool> {
    run_write_transaction(connection, |transaction| {
        apply_user_list_changes_in(
            transaction,
            &UserListChanges {
                expected_username: None,
                entries: std::slice::from_ref(entry),
                removed_media_ids: &[],
            },
        )
    })
}
