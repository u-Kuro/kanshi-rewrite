//! The custom dislike table. The field is the key, so one field holds one dislike.
use rusqlite::Transaction;

use super::custom_dislike_field::CustomDislikeField;
use super::custom_dislike_record::DislikeStrength;
use crate::kernel::storage::{json_text, one_of, required, strict_table};

/// # Errors
/// `SQLite` refuses the statement, for instance because the table already exists.
pub fn create_custom_dislike_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "custom_dislike_record",
        &[
            format!(
                "{} PRIMARY KEY",
                required(one_of("field_name", CustomDislikeField::WIRE_NAMES))
            ),
            required(one_of("strength", DislikeStrength::WIRE_NAMES)),
            required(json_text("condition")),
        ],
    ))
}
