//! The stored exclusions (`algorithm_filter_store.ts`).
use rusqlite::{Connection, Transaction};

use super::algorithm_feature::AlgorithmFeature;
use crate::kernel::storage::run_write_transaction;

use super::algorithm_filter_record::AlgorithmFilterRecord;

const EXCLUDE_FEATURE: &str = "INSERT OR IGNORE INTO algorithm_filter (feature_name) VALUES (?1)";

/// In feature name order.
///
/// # Errors
/// The store fails, or one record is corrupt.
pub fn read_excluded_algorithm_features(connection: &Connection) -> rusqlite::Result<Vec<AlgorithmFeature>> {
    connection
        .prepare("SELECT feature_name FROM algorithm_filter ORDER BY feature_name")?
        .query_map([], |row| row.get(0))?
        .collect()
}

/// All of the features change or none does. A feature already in the wanted state is not an error.
///
/// # Errors
/// The store fails.
pub fn set_algorithm_features_excluded(
    connection: &mut Connection,
    features: &[AlgorithmFeature],
    is_excluded: bool,
) -> rusqlite::Result<()> {
    let change = if is_excluded {
        EXCLUDE_FEATURE
    } else {
        "DELETE FROM algorithm_filter WHERE feature_name = ?1"
    };
    run_write_transaction(connection, |transaction| {
        change_each_feature(transaction, change, features)
    })
}

fn change_each_feature(
    transaction: &Transaction<'_>,
    change: &str,
    features: &[AlgorithmFeature],
) -> rusqlite::Result<()> {
    let mut statement = transaction.prepare(change)?;
    features
        .iter()
        .try_for_each(|feature| statement.execute([feature]).map(drop))
}

/// Leaves exactly `records` excluded inside the caller's transaction.
///
/// # Errors
/// The store fails.
pub fn replace_algorithm_filter_records(
    transaction: &Transaction<'_>,
    records: &[AlgorithmFilterRecord],
) -> rusqlite::Result<()> {
    transaction.execute("DELETE FROM algorithm_filter", [])?;
    let features: Vec<AlgorithmFeature> = records.iter().map(|record| record.feature_name).collect();
    change_each_feature(transaction, EXCLUDE_FEATURE, &features)
}
