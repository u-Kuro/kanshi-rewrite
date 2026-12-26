//! One row per filtered feature. A feature without a row is fed whole.
use rusqlite::Transaction;

use super::algorithm_feature::AlgorithmFeature;
use crate::kernel::storage::{integer_between, json_text, one_of, required, strict_table};

/// # Errors
/// `SQLite` refuses the statement, for instance because the table already exists.
pub fn create_algorithm_filter_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "algorithm_filter",
        &[
            format!(
                "{} PRIMARY KEY",
                required(one_of("feature_name", AlgorithmFeature::WIRE_NAMES))
            ),
            required(integer_between("is_excluded", 0, 1)),
            required(json_text("included_values")),
            required(json_text("excluded_values")),
        ],
    ))
}
