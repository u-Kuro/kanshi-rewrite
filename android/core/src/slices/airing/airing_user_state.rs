//! What the user did with releases (U11, D80). Only the phone writes it, and its backups carry it.
use std::collections::BTreeSet;

use rusqlite::{Connection, Row, Transaction, params};
use serde::{Deserialize, Serialize};

use crate::kernel::storage::{JsonColumn, integer_between, json_text, media_id_column, required, strict_table};
use crate::slices::catalog::MediaId;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiringUserState {
    pub media_id: MediaId,
    pub notifications_enabled: bool,
    pub seen_episodes: BTreeSet<u32>,
    pub dismissed_episodes: BTreeSet<u32>,
}

/// # Errors
/// When `SQLite` refuses the statement.
pub fn create_airing_user_state_table(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "airing_user_state",
        &[
            required(media_id_column("media_id")) + " PRIMARY KEY",
            required(integer_between("notifications_enabled", 0, 1)),
            required(json_text("seen_episodes")),
            required(json_text("dismissed_episodes")),
        ],
    ))
}

/// Writes the state of one media, over what it had.
///
/// # Errors
/// When the store fails.
pub fn save_airing_user_state(connection: &Connection, state: &AiringUserState) -> rusqlite::Result<()> {
    connection.execute(
        "INSERT OR REPLACE INTO airing_user_state
         (media_id, notifications_enabled, seen_episodes, dismissed_episodes) VALUES (?1, ?2, ?3, ?4)",
        params![
            state.media_id,
            state.notifications_enabled,
            JsonColumn(&state.seen_episodes),
            JsonColumn(&state.dismissed_episodes)
        ],
    )?;
    Ok(())
}

/// # Errors
/// When the store fails.
pub fn replace_airing_user_states(transaction: &Transaction<'_>, states: &[AiringUserState]) -> rusqlite::Result<()> {
    transaction.execute("DELETE FROM airing_user_state", [])?;
    states
        .iter()
        .try_for_each(|state| save_airing_user_state(transaction, state))
}

fn read_state(row: &Row<'_>) -> rusqlite::Result<AiringUserState> {
    Ok(AiringUserState {
        media_id: row.get("media_id")?,
        notifications_enabled: row.get("notifications_enabled")?,
        seen_episodes: row.get::<_, JsonColumn<BTreeSet<u32>>>("seen_episodes")?.0,
        dismissed_episodes: row.get::<_, JsonColumn<BTreeSet<u32>>>("dismissed_episodes")?.0,
    })
}

/// # Errors
/// When the store fails.
pub fn read_airing_user_states(connection: &Connection) -> rusqlite::Result<Vec<AiringUserState>> {
    connection
        .prepare("SELECT * FROM airing_user_state ORDER BY media_id")?
        .query_map([], read_state)?
        .collect()
}
