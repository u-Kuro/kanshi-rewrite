//! The user list tables. The state table holds one row.
use rusqlite::Transaction;

use super::user_list_record::MediaListStatus;
use crate::kernel::storage::{count, media_id_column, one_of, percent, required, strict_table, text, timestamp};

pub const USER_LIST_ENTRY_TABLE: &str = "user_list_entry";
pub(super) const USER_LIST_STATE_KEY: &str = "current_user";

/// # Errors
/// `SQLite` refuses a statement, for instance because a table already exists.
pub fn create_user_list_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    let tables = [
        strict_table(
            USER_LIST_ENTRY_TABLE,
            &[
                format!("{} PRIMARY KEY", required(media_id_column("media_id"))),
                required(one_of("list_status", MediaListStatus::WIRE_NAMES)),
                required(percent("score")),
                required(count("progress")),
                required(count("progress_volumes")),
            ],
        ),
        strict_table(
            "user_list_state",
            &[
                format!("{} PRIMARY KEY", required(one_of("state_key", &[USER_LIST_STATE_KEY]))),
                required(text("username")),
                timestamp("user_updated_at"),
            ],
        ),
    ];
    transaction.execute_batch(&tables.concat())
}
