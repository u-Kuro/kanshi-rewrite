//! The one `SQLite` store: opening, migrations and write transactions. Slices own their tables.
mod json_column;
mod row_inserter;
mod store_opener;
mod stored_enum;
mod table_definitions;
mod transaction_helper;

pub use json_column::JsonColumn;
pub use row_inserter::RowInserter;
pub use store_opener::{MigrationStep, OpenedStore, StoreError, open_versioned_store};
pub use stored_enum::StoredName;
pub(crate) use stored_enum::stored_enum;
pub use table_definitions::{
    count, integer_between, json_text, media_id_column, one_of, percent, real, required, strict_table, text, timestamp,
};
pub use transaction_helper::run_write_transaction;
