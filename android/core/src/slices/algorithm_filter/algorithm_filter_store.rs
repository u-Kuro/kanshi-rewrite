//! The stored feature choices (`algorithm_filter_store.ts`).
use rusqlite::types::Type;
use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};

use super::algorithm_feature::AlgorithmFeature;
use super::algorithm_filter_record::{AlgorithmFilterRecord, UncheckedFilterRecord};
use crate::kernel::contracts::{ContractViolation, NonEmptyText};
use crate::kernel::storage::{JsonColumn, run_write_transaction};

const SELECT_RECORDS: &str = "SELECT feature_name, is_excluded, included_values, excluded_values FROM algorithm_filter";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ValueChoice {
    Included,
    Excluded,
    Ignored,
}

fn refused(violation: ContractViolation) -> rusqlite::Error {
    rusqlite::Error::FromSqlConversionFailure(0, Type::Text, Box::new(violation))
}

fn record_of(row: &Row<'_>) -> rusqlite::Result<AlgorithmFilterRecord> {
    let JsonColumn(included_values) = row.get(2)?;
    let JsonColumn(excluded_values) = row.get(3)?;
    UncheckedFilterRecord {
        feature_name: row.get(0)?,
        is_excluded: row.get(1)?,
        included_values,
        excluded_values,
    }
    .try_into()
    .map_err(refused)
}

/// In feature name order.
///
/// # Errors
/// The store fails, or one record is corrupt.
pub fn read_algorithm_filter_records(connection: &Connection) -> rusqlite::Result<Vec<AlgorithmFilterRecord>> {
    connection
        .prepare(&format!("{SELECT_RECORDS} ORDER BY feature_name"))?
        .query_map([], record_of)?
        .collect()
}

/// The features that are switched off whole.
#[must_use]
pub fn excluded_features_of(records: &[AlgorithmFilterRecord]) -> Vec<AlgorithmFeature> {
    records
        .iter()
        .filter(|record| record.is_excluded)
        .map(|record| record.feature_name)
        .collect()
}

/// In feature name order.
///
/// # Errors
/// The store fails, or one record is corrupt.
pub fn read_excluded_algorithm_features(connection: &Connection) -> rusqlite::Result<Vec<AlgorithmFeature>> {
    Ok(excluded_features_of(&read_algorithm_filter_records(connection)?))
}

fn put_record(transaction: &Transaction<'_>, record: &AlgorithmFilterRecord) -> rusqlite::Result<()> {
    transaction.execute(
        "INSERT OR REPLACE INTO algorithm_filter (feature_name, is_excluded, included_values, excluded_values) \
         VALUES (?1, ?2, ?3, ?4)",
        params![
            record.feature_name,
            record.is_excluded,
            JsonColumn(&record.included_values),
            JsonColumn(&record.excluded_values),
        ],
    )?;
    Ok(())
}

/// A record that filters nothing is not kept.
fn change_record(
    transaction: &Transaction<'_>,
    feature: AlgorithmFeature,
    change: impl FnOnce(&mut AlgorithmFilterRecord),
) -> rusqlite::Result<()> {
    let mut record = transaction
        .query_row(
            &format!("{SELECT_RECORDS} WHERE feature_name = ?1"),
            [feature],
            record_of,
        )
        .optional()?
        .unwrap_or_else(|| AlgorithmFilterRecord::whole(feature, false));
    change(&mut record);
    if record.filters_nothing() {
        transaction.execute("DELETE FROM algorithm_filter WHERE feature_name = ?1", [feature])?;
        return Ok(());
    }
    put_record(transaction, &record)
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
    run_write_transaction(connection, |transaction| {
        features
            .iter()
            .try_for_each(|&feature| change_record(transaction, feature, |record| record.is_excluded = is_excluded))
    })
}

fn choose(values: &mut Vec<NonEmptyText>, value: &NonEmptyText, is_chosen: bool) {
    values.retain(|own| own != value);
    if is_chosen {
        values.push(value.clone());
    }
}

/// # Errors
/// The store fails, or the feature has no named values.
pub fn set_algorithm_value_choice(
    connection: &mut Connection,
    feature: AlgorithmFeature,
    value: &NonEmptyText,
    choice: ValueChoice,
) -> rusqlite::Result<()> {
    if !feature.has_named_values() {
        return Err(refused(ContractViolation("the feature has no named values")));
    }
    run_write_transaction(connection, |transaction| {
        change_record(transaction, feature, |record| {
            choose(&mut record.included_values, value, choice == ValueChoice::Included);
            choose(&mut record.excluded_values, value, choice == ValueChoice::Excluded);
        })
    })
}

/// Leaves exactly `records` stored inside the caller's transaction.
///
/// # Errors
/// The store fails.
pub fn replace_algorithm_filter_records(
    transaction: &Transaction<'_>,
    records: &[AlgorithmFilterRecord],
) -> rusqlite::Result<()> {
    transaction.execute("DELETE FROM algorithm_filter", [])?;
    records.iter().try_for_each(|record| put_record(transaction, record))
}
