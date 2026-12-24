//! The one Android store, put together from the tables of the slices.
use std::path::Path;

use rusqlite::Transaction;

use crate::kernel::storage::{MigrationStep, OpenedStore, StoreError, open_versioned_store};
use crate::slices::account::create_account_tables;
use crate::slices::airing::create_airing_tables;
use crate::slices::algorithm_filter::create_algorithm_filter_tables;
use crate::slices::catalog::create_catalog_tables;
use crate::slices::categories::create_category_tables;
use crate::slices::custom_dislikes::create_custom_dislike_tables;
use crate::slices::media_list::register_title_search;
use crate::slices::recommendations::create_recommendation_tables;
use crate::slices::settings::create_setting_tables;
use crate::slices::user_list::create_user_list_tables;

/// Raised by hand together with a new migration step. Nothing is released yet, so version 1 creates everything.
pub const ANDROID_STORE_SCHEMA_VERSION: u32 = 1;

const MIGRATION_STEPS: &[MigrationStep] = &[MigrationStep {
    from_version: 0,
    to_version: ANDROID_STORE_SCHEMA_VERSION,
    run: create_tables,
}];

fn create_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    create_catalog_tables(transaction)?;
    create_category_tables(transaction)?;
    create_custom_dislike_tables(transaction)?;
    create_user_list_tables(transaction)?;
    create_recommendation_tables(transaction)?;
    create_algorithm_filter_tables(transaction)?;
    create_setting_tables(transaction)?;
    create_airing_tables(transaction)?;
    create_account_tables(transaction)
}

/// # Errors
/// See [`open_versioned_store`].
pub fn open_store(path: &Path) -> Result<OpenedStore, StoreError> {
    let opened = open_versioned_store(path, ANDROID_STORE_SCHEMA_VERSION, MIGRATION_STEPS)?;
    if let OpenedStore::Ready(connection) = &opened {
        register_title_search(connection)?;
    }
    Ok(opened)
}

#[cfg(test)]
mod tests {
    use rusqlite::Connection;

    use crate::test_support::{ScratchDirectory, open_scratch_store};

    const VALID_ENTRY: &str = "INSERT INTO media_entry
        (media_id, updated_at, media_type, popularity, favourites, trending, cover_image)
        VALUES (1, 0, 'ANIME', 0, 0, 0, 'https://example.invalid/cover.png')";

    fn count(connection: &Connection, query: &str) -> u32 {
        connection.query_row(query, [], |row| row.get(0)).unwrap()
    }

    const VERSION_ONE_TABLE_COUNT: u32 = 23;

    #[test]
    fn every_table_is_strict() {
        let scratch = ScratchDirectory::new("strict");
        let connection = open_scratch_store(&scratch);
        let tables = "SELECT count(*) FROM pragma_table_list
            WHERE schema = 'main' AND type = 'table' AND name NOT LIKE 'sqlite%'";
        assert_eq!(count(&connection, tables), VERSION_ONE_TABLE_COUNT);
        assert_eq!(
            count(&connection, &format!("{tables} AND strict = 1")),
            VERSION_ONE_TABLE_COUNT
        );
    }

    #[test]
    fn refuses_what_the_record_types_refuse() {
        let scratch = ScratchDirectory::new("checks");
        let connection = open_scratch_store(&scratch);
        connection.execute_batch(VALID_ENTRY).unwrap();
        connection
            .execute_batch("INSERT INTO media_genre VALUES (1, 0, 'Action')")
            .unwrap();
        for statement in [
            "UPDATE media_entry SET weighted_score = 101",
            "UPDATE media_entry SET media_type = 'BOOK'",
            "UPDATE media_entry SET popularity = 'many'",
            "UPDATE media_entry SET cover_image = 'x'",
            "INSERT INTO media_genre VALUES (2, 0, 'Action')",
            "INSERT INTO media_entry_details (media_id, trailer_id) VALUES (1, 'abc')",
        ] {
            assert!(connection.execute_batch(statement).is_err(), "{statement}");
        }
        connection.execute_batch("DELETE FROM media_entry").unwrap();
        assert_eq!(count(&connection, "SELECT count(*) FROM media_genre"), 0);
    }
}
