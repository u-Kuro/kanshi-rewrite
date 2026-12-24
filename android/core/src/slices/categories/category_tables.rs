//! The category tables. Each CHECK mirrors the type the record is read into.
use rusqlite::Transaction;

use super::category_record::HiddenMediaMode;
use crate::kernel::storage::{integer_between, json_text, media_id_column, one_of, required, strict_table, text};

/// # Errors
/// `SQLite` refuses a statement, for instance because a table already exists.
pub fn create_category_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    let tables = [
        strict_table(
            "category_record",
            &[
                format!("{} PRIMARY KEY", required(text("category_id"))),
                required(text("name")),
                required(integer_between("position", 0, u32::MAX)),
                required(one_of("hidden_media_mode", HiddenMediaMode::WIRE_NAMES)),
                json_text("media_filters"),
                json_text("sort_choice"),
            ],
        ),
        strict_table(
            "category_hidden_media",
            &[
                format!(
                    "{} REFERENCES category_record (category_id) ON DELETE CASCADE",
                    required(text("category_id"))
                ),
                required(media_id_column("media_id")),
                "PRIMARY KEY (category_id, media_id)".to_owned(),
            ],
        ),
    ];
    transaction.execute_batch(&tables.concat())
}
