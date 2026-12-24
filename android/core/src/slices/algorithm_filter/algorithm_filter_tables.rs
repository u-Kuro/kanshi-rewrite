//! One row per excluded feature. A feature without a row is included.
use rusqlite::Transaction;

use super::algorithm_feature::AlgorithmFeature;
use crate::kernel::storage::{one_of, required, strict_table};

/// # Errors
/// `SQLite` refuses the statement, for instance because the table already exists.
pub fn create_algorithm_filter_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "algorithm_filter",
        &[format!(
            "{} PRIMARY KEY",
            required(one_of("feature_name", AlgorithmFeature::WIRE_NAMES))
        )],
    ))
}
