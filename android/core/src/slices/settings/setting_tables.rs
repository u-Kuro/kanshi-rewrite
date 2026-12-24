use rusqlite::Transaction;

use crate::kernel::storage::{json_text, required, strict_table, text};

/// # Errors
/// The store fails.
pub fn create_setting_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "setting_entry",
        &[
            format!("{} PRIMARY KEY", required(text("entry_name"))),
            required(json_text("value")),
        ],
    ))
}
