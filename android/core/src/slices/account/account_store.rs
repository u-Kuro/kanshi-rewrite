use std::num::NonZeroU32;

use rusqlite::{Connection, OptionalExtension, Transaction, params};

use crate::kernel::contracts::NonEmptyText;
use crate::kernel::storage::{integer_between, required, run_write_transaction, strict_table, text};

/// Each table holds one row.
const ONLY_ROW_KEY: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccountSession {
    /// Sealed by the platform (Android Keystore); only the platform can open it.
    pub sealed_access_token: NonEmptyText,
    pub expires_at_ms: Option<i64>,
    pub user_id: NonZeroU32,
    pub user_name: NonEmptyText,
}

fn row_key_column() -> String {
    required(integer_between("row_key", ONLY_ROW_KEY, ONLY_ROW_KEY)) + " PRIMARY KEY"
}

/// # Errors
/// When `SQLite` refuses a statement.
pub fn create_account_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "account_session",
        &[
            row_key_column(),
            required(text("sealed_access_token")),
            "expires_at_ms INTEGER CHECK (expires_at_ms >= 0)".to_owned(),
            required(integer_between("user_id", 1, u32::MAX)),
            required(text("user_name")),
        ],
    ))?;
    transaction.execute_batch(&strict_table(
        "account_pending_sign_in",
        &[row_key_column(), required("started_at_ms INTEGER".to_owned())],
    ))
}

/// Call right before leaving for the `AniList` sign-in page.
///
/// # Errors
/// When the store fails.
pub fn mark_sign_in_pending(connection: &Connection, started_at_ms: i64) -> rusqlite::Result<()> {
    connection.execute(
        "INSERT OR REPLACE INTO account_pending_sign_in (row_key, started_at_ms) VALUES (?1, ?2)",
        params![ONLY_ROW_KEY, started_at_ms],
    )?;
    Ok(())
}

/// # Errors
/// When the store fails.
pub fn read_pending_sign_in_start(connection: &Connection) -> rusqlite::Result<Option<i64>> {
    connection
        .query_row("SELECT started_at_ms FROM account_pending_sign_in", [], |row| {
            row.get(0)
        })
        .optional()
}

/// `None` when nobody is signed in.
///
/// # Errors
/// When the store fails.
pub fn read_account_session(connection: &Connection) -> rusqlite::Result<Option<AccountSession>> {
    connection
        .query_row("SELECT * FROM account_session", [], |row| {
            Ok(AccountSession {
                sealed_access_token: row.get("sealed_access_token")?,
                expires_at_ms: row.get("expires_at_ms")?,
                user_id: row.get("user_id")?,
                user_name: row.get("user_name")?,
            })
        })
        .optional()
}

/// Stores the session and removes the pending mark in one transaction. False, and nothing written,
/// when the mark is gone: a sign out while the Viewer request was running must win.
///
/// # Errors
/// When the store fails.
pub fn store_session_if_pending(connection: &mut Connection, session: &AccountSession) -> rusqlite::Result<bool> {
    run_write_transaction(connection, |transaction| {
        if transaction.execute("DELETE FROM account_pending_sign_in", [])? == 0 {
            return Ok(false);
        }
        transaction.execute(
            "INSERT OR REPLACE INTO account_session
             (row_key, sealed_access_token, expires_at_ms, user_id, user_name) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                ONLY_ROW_KEY,
                session.sealed_access_token,
                session.expires_at_ms,
                session.user_id,
                session.user_name
            ],
        )?;
        Ok(true)
    })
}

/// Removes the token and any pending sign-in. Stored list data stays.
///
/// # Errors
/// When the store fails.
pub fn sign_out(connection: &mut Connection) -> rusqlite::Result<()> {
    run_write_transaction(connection, |transaction| {
        transaction.execute_batch("DELETE FROM account_session; DELETE FROM account_pending_sign_in;")
    })
}
