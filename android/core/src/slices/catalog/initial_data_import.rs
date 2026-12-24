//! Replaces the catalog with the content of an `initial_data` container, in one transaction.
use std::collections::BTreeMap;
use std::fmt;
use std::io::Read;

use rusqlite::Connection;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::value::RawValue;

use super::catalog_rows::CatalogRows;
use super::catalog_tables::{MEDIA_ENTRY_TABLE, SYNC_MARK_TABLE};
use super::{MediaEntry, MediaEntryDetails};
use crate::kernel::container::{ContainerError, ContainerReader};
use crate::kernel::contracts::{ContainerKind, ContainerManifestLine, ReleaseNumber};
use crate::kernel::storage::run_write_transaction;

const MEDIA_ENTRY_KIND: &str = "media_entry";
const MEDIA_ENTRY_DETAILS_KIND: &str = "media_entry_details";
const SYNC_MARK_KIND: &str = "catalog_sync_mark";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SyncMark {
    latest_updated_at: u64,
}

#[derive(Debug, Default)]
pub struct ImportReport {
    /// Records of kinds the catalog does not store, by kind.
    pub skipped_record_counts: BTreeMap<String, u64>,
}

#[derive(Debug)]
pub enum ImportError {
    Container(ContainerError),
    Database(rusqlite::Error),
    NotInitialData {
        written_by_release_number: ReleaseNumber,
    },
    NoMediaEntries {
        written_by_release_number: ReleaseNumber,
    },
    InvalidRecord {
        record_kind: String,
        reason: serde_json::Error,
    },
}

impl fmt::Display for ImportError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Container(error) => error.fmt(formatter),
            Self::Database(error) => write!(formatter, "The store failed: {error}"),
            Self::NotInitialData { .. } => formatter.write_str("This file is not initial data"),
            Self::NoMediaEntries { .. } => formatter.write_str("The file holds no media entries"),
            Self::InvalidRecord { record_kind, reason } => write!(formatter, "A {record_kind} record is bad: {reason}"),
        }
    }
}

impl std::error::Error for ImportError {}

impl From<ContainerError> for ImportError {
    fn from(error: ContainerError) -> Self {
        Self::Container(error)
    }
}

impl From<rusqlite::Error> for ImportError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Database(error)
    }
}

/// Any failure, from a bad line to counts that differ, leaves the old catalog.
///
/// # Errors
/// The file is not usable initial data, or the store fails.
pub fn import_initial_data(connection: &mut Connection, compressed: impl Read) -> Result<ImportReport, ImportError> {
    let reader = ContainerReader::open(compressed)?;
    require_catalog_manifest(reader.manifest())?;
    run_write_transaction(connection, |transaction| {
        // The list tables and the details are emptied along with their entries.
        transaction.execute_batch(&format!(
            "DELETE FROM {MEDIA_ENTRY_TABLE}; DELETE FROM {SYNC_MARK_TABLE};"
        ))?;
        let mut rows = CatalogRows::new(transaction);
        let mut report = ImportReport::default();
        reader.for_each_record(|record_kind, record| -> Result<(), ImportError> {
            match record_kind {
                MEDIA_ENTRY_KIND => rows.insert_entry(&read_record::<MediaEntry>(record_kind, record)?)?,
                MEDIA_ENTRY_DETAILS_KIND => {
                    rows.insert_details(&read_record::<MediaEntryDetails>(record_kind, record)?)?;
                }
                SYNC_MARK_KIND => {
                    rows.insert_sync_mark(read_record::<SyncMark>(record_kind, record)?.latest_updated_at)?;
                }
                skipped_kind => *report.skipped_record_counts.entry(skipped_kind.to_owned()).or_default() += 1,
            }
            Ok(())
        })?;
        Ok(report)
    })
}

/// Refused before anything is written: another kind of file, or one that would leave the catalog empty.
fn require_catalog_manifest(manifest: &ContainerManifestLine) -> Result<(), ImportError> {
    let written_by_release_number = manifest.written_by_release_number;
    if manifest.kind != ContainerKind::InitialData {
        return Err(ImportError::NotInitialData {
            written_by_release_number,
        });
    }
    let mut entry_counts = manifest
        .record_counts
        .iter()
        .filter(|(kind, _)| kind.as_str() == MEDIA_ENTRY_KIND);
    if entry_counts.all(|(_, count)| *count == 0) {
        return Err(ImportError::NoMediaEntries {
            written_by_release_number,
        });
    }
    Ok(())
}

fn read_record<Record: DeserializeOwned>(record_kind: &str, record: &RawValue) -> Result<Record, ImportError> {
    serde_json::from_str(record.get()).map_err(|reason| ImportError::InvalidRecord {
        record_kind: record_kind.to_owned(),
        reason,
    })
}
