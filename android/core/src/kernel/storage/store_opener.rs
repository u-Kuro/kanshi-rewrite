//! Opens the store at the schema version this release knows. All pending steps run in one transaction,
//! and a store that a newer release has already upgraded is left untouched.
use std::fmt;
use std::path::Path;

use rusqlite::{Connection, Transaction};

use super::run_write_transaction;

const SCHEMA_VERSION_PRAGMA: &str = "user_version";
const JOURNAL_MODE: &str = "wal";
const SYNCHRONOUS_MODE: &str = "FULL";
const FOREIGN_KEYS_MODE: &str = "ON";

#[derive(Debug, Clone, Copy)]
pub struct MigrationStep {
    pub from_version: u32,
    pub to_version: u32,
    pub run: fn(&Transaction<'_>) -> rusqlite::Result<()>,
}

#[derive(Debug)]
pub enum OpenedStore {
    Ready(Connection),
    NewerRelease { found_version: u32 },
}

#[derive(Debug)]
pub enum StoreError {
    Database(rusqlite::Error),
    JournalModeRefused { journal_mode: String },
    MissingMigrationStep { from_version: u32, to_version: u32 },
}

impl fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Database(error) => write!(formatter, "The store failed: {error}"),
            Self::JournalModeRefused { journal_mode } => {
                write!(formatter, "The store stayed in journal mode {journal_mode}")
            }
            Self::MissingMigrationStep {
                from_version,
                to_version,
            } => {
                write!(
                    formatter,
                    "No migration step leads from version {from_version} towards {to_version}"
                )
            }
        }
    }
}

impl std::error::Error for StoreError {}

impl From<rusqlite::Error> for StoreError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Database(error)
    }
}

/// # Errors
/// The database cannot be used, a step fails (nothing is changed then) or the steps have a gap.
pub fn open_versioned_store(
    path: &Path,
    schema_version: u32,
    steps: &[MigrationStep],
) -> Result<OpenedStore, StoreError> {
    let mut connection = Connection::open(path)?;
    // Checked before anything that writes, the journal mode included.
    let found_version = read_schema_version(&connection)?;
    if found_version > schema_version {
        return Ok(OpenedStore::NewerRelease { found_version });
    }
    configure_connection(&connection)?;
    run_write_transaction(&mut connection, |transaction| {
        migrate(transaction, schema_version, steps)
    })?;
    Ok(OpenedStore::Ready(connection))
}

fn read_schema_version(connection: &Connection) -> rusqlite::Result<u32> {
    connection.pragma_query_value(None, SCHEMA_VERSION_PRAGMA, |row| row.get(0))
}

fn configure_connection(connection: &Connection) -> Result<(), StoreError> {
    let journal_mode: String =
        connection.pragma_update_and_check(None, "journal_mode", JOURNAL_MODE, |row| row.get(0))?;
    if journal_mode != JOURNAL_MODE {
        return Err(StoreError::JournalModeRefused { journal_mode });
    }
    connection.pragma_update(None, "synchronous", SYNCHRONOUS_MODE)?;
    connection.pragma_update(None, "foreign_keys", FOREIGN_KEYS_MODE)?;
    Ok(())
}

fn migrate(transaction: &Transaction<'_>, schema_version: u32, steps: &[MigrationStep]) -> Result<(), StoreError> {
    let mut reached_version = read_schema_version(transaction)?;
    while reached_version < schema_version {
        let step = steps
            .iter()
            .find(|step| step.from_version == reached_version)
            .filter(|step| step.to_version > reached_version && step.to_version <= schema_version)
            .ok_or(StoreError::MissingMigrationStep {
                from_version: reached_version,
                to_version: schema_version,
            })?;
        (step.run)(transaction)?;
        transaction.pragma_update(None, SCHEMA_VERSION_PRAGMA, step.to_version)?;
        reached_version = step.to_version;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::ScratchDirectory;

    const FIRST: MigrationStep = MigrationStep {
        from_version: 0,
        to_version: 1,
        run: |transaction| transaction.execute_batch("CREATE TABLE kept (value INTEGER) STRICT"),
    };
    const SECOND: MigrationStep = MigrationStep {
        from_version: 1,
        to_version: 2,
        run: |transaction| transaction.execute_batch("INSERT INTO kept VALUES (1); CREATE TABLE added (value TEXT)"),
    };
    const FAILING_THIRD: MigrationStep = MigrationStep {
        from_version: 2,
        to_version: 3,
        run: |transaction| transaction.execute_batch("INSERT INTO kept VALUES ('not an integer')"),
    };

    fn ready(path: &Path, schema_version: u32, steps: &[MigrationStep]) -> Connection {
        match open_versioned_store(path, schema_version, steps).unwrap() {
            OpenedStore::Ready(connection) => connection,
            OpenedStore::NewerRelease { found_version } => panic!("newer release {found_version}"),
        }
    }

    fn count(connection: &Connection, query: &str) -> u32 {
        connection.query_row(query, [], |row| row.get(0)).unwrap()
    }

    const TABLE_COUNT: &str = "SELECT count(*) FROM sqlite_schema WHERE type = 'table'";
    const ROW_COUNT: &str = "SELECT count(*) FROM kept";

    #[test]
    fn a_failing_step_rolls_back_every_pending_step() {
        let scratch = ScratchDirectory::new("rollback");
        let path = scratch.database_path();
        drop(ready(&path, 1, &[FIRST]));

        let failed = open_versioned_store(&path, 3, &[FIRST, SECOND, FAILING_THIRD]);
        assert!(matches!(failed, Err(StoreError::Database(_))));

        let connection = ready(&path, 1, &[FIRST]);
        assert_eq!(read_schema_version(&connection).unwrap(), 1);
        assert_eq!(count(&connection, TABLE_COUNT), 1);
        assert_eq!(count(&connection, ROW_COUNT), 0);
    }

    #[test]
    fn runs_each_pending_step_once_and_sets_the_connection_up() {
        let scratch = ScratchDirectory::new("steps");
        let path = scratch.database_path();
        drop(ready(&path, 2, &[FIRST, SECOND]));

        let connection = ready(&path, 2, &[FIRST, SECOND]);
        assert_eq!(read_schema_version(&connection).unwrap(), 2);
        assert_eq!(count(&connection, ROW_COUNT), 1);
        assert_eq!(count(&connection, "PRAGMA foreign_keys"), 1);
        // 2 is SQLite's number for FULL.
        assert_eq!(count(&connection, "PRAGMA synchronous"), 2);
    }

    #[test]
    fn leaves_a_store_of_a_newer_release_alone() {
        let scratch = ScratchDirectory::new("newer");
        let path = scratch.database_path();
        drop(ready(&path, 2, &[FIRST, SECOND]));

        let opened = open_versioned_store(&path, 1, &[FIRST]).unwrap();
        assert!(matches!(opened, OpenedStore::NewerRelease { found_version: 2 }));
    }

    #[test]
    fn refuses_a_gap_in_the_steps() {
        let scratch = ScratchDirectory::new("gap");
        let opened = open_versioned_store(&scratch.database_path(), 2, &[FIRST]);
        assert!(matches!(
            opened,
            Err(StoreError::MissingMigrationStep {
                from_version: 1,
                to_version: 2
            })
        ));
        assert_eq!(count(&ready(&scratch.database_path(), 0, &[]), TABLE_COUNT), 0);
    }
}
