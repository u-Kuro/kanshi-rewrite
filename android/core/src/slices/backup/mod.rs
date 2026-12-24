//! Backup export and restore of the user's own records, in the web's file format.
mod backup_error;
mod backup_export;
mod backup_restore;
mod backup_snapshot;

#[cfg(test)]
mod backup_record_shape_tests;
#[cfg(test)]
mod backup_restore_tests;

pub use backup_error::BackupError;
pub use backup_export::{ReleaseIdentity, export_backup};
pub use backup_restore::restore_backup;
