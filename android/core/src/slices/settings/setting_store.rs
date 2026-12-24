use rusqlite::{Connection, Transaction};

use super::setting_entry::SettingEntry;
use crate::kernel::storage::JsonColumn;

/// # Errors
/// The store fails, or one entry is corrupt.
pub fn read_setting_entries(connection: &Connection) -> rusqlite::Result<Vec<SettingEntry>> {
    connection
        .prepare(
            "SELECT json_object('entry_name', entry_name, 'value', json(value)) FROM setting_entry
                ORDER BY entry_name",
        )?
        .query_map([], |row| Ok(row.get::<_, JsonColumn<SettingEntry>>(0)?.0))?
        .collect()
}

/// Leaves exactly `entries` inside the caller's transaction.
///
/// # Errors
/// The store fails, or a name repeats.
pub fn replace_setting_entries(transaction: &Transaction<'_>, entries: &[SettingEntry]) -> rusqlite::Result<()> {
    transaction.execute("DELETE FROM setting_entry", [])?;
    let mut statement = transaction
        .prepare("INSERT INTO setting_entry (entry_name, value) VALUES (?1 ->> '$.entry_name', ?1 -> '$.value')")?;
    entries
        .iter()
        .try_for_each(|entry| statement.execute([JsonColumn(entry)]).map(drop))
}
