//! Each change is one statement, so it is atomic on its own and also works inside a caller's transaction.
use rusqlite::types::Type;
use rusqlite::{Connection, Row, Transaction, params};

use super::custom_dislike_field::CustomDislikeField;
use super::custom_dislike_record::{CustomDislikeRecord, DislikeCondition};
use crate::kernel::contracts::ContractViolation;
use crate::kernel::storage::JsonColumn;

const CONDITION_COLUMN: usize = 2;

fn record_of(row: &Row<'_>) -> rusqlite::Result<CustomDislikeRecord> {
    let condition = row.get::<_, JsonColumn<DislikeCondition>>(CONDITION_COLUMN)?.0;
    CustomDislikeRecord::new(row.get(0)?, row.get(1)?, condition).ok_or_else(|| {
        let violation = ContractViolation("the condition kind does not belong to the field");
        rusqlite::Error::FromSqlConversionFailure(CONDITION_COLUMN, Type::Text, Box::new(violation))
    })
}

/// Every stored dislike in field name order.
///
/// # Errors
/// The store fails, or one record is corrupt: a user record is never silently dropped.
pub fn read_custom_dislikes(connection: &Connection) -> rusqlite::Result<Vec<CustomDislikeRecord>> {
    connection
        .prepare("SELECT field_name, strength, condition FROM custom_dislike_record ORDER BY field_name")?
        .query_map([], record_of)?
        .collect()
}

/// A record for the same field replaces the old one.
///
/// # Errors
/// The store fails.
pub fn save_custom_dislike(connection: &Connection, record: &CustomDislikeRecord) -> rusqlite::Result<()> {
    connection.execute(
        "INSERT OR REPLACE INTO custom_dislike_record (field_name, strength, condition) VALUES (?1, ?2, ?3)",
        params![record.field(), record.strength(), JsonColumn(record.condition())],
    )?;
    Ok(())
}

/// A field without a dislike is not an error.
///
/// # Errors
/// The store fails.
pub fn remove_custom_dislike(connection: &Connection, field: CustomDislikeField) -> rusqlite::Result<()> {
    connection.execute("DELETE FROM custom_dislike_record WHERE field_name = ?1", [field])?;
    Ok(())
}

/// Leaves exactly `records` inside the caller's transaction.
///
/// # Errors
/// The store fails.
pub fn replace_custom_dislikes(transaction: &Transaction<'_>, records: &[CustomDislikeRecord]) -> rusqlite::Result<()> {
    transaction.execute("DELETE FROM custom_dislike_record", [])?;
    records
        .iter()
        .try_for_each(|record| save_custom_dislike(transaction, record))
}
