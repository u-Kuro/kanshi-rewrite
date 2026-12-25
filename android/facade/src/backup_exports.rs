//! Back Up Data and Restore Backup over file paths; Kotlin moves the file to and from the chosen folder.
use std::io::{BufRead, ErrorKind};
use std::num::NonZeroU64;
use std::path::Path;

use kanshi_core::kernel::container::ContainerError;
use kanshi_core::kernel::contracts::ReleaseLabel;
use kanshi_core::slices::backup::{BackupError, ReleaseIdentity, export_backup, restore_backup};

use crate::core_facade::{KanshiCore, open_compressed};
use crate::facade_error::FacadeError;

/// The first bytes of every gzip file.
const GZIP_MAGIC: [u8; 2] = [0x1f, 0x8b];

/// Why a backup was refused, as the web words it in `backup_failure_label_keys.ts`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum BackupFailure {
    NotABackup,
    Damaged,
    Incomplete,
    NewerVersion,
    UnknownRecords,
    RepeatedItem,
    TooFewCategories,
    Unexpected,
}

fn failure_of(error: &BackupError) -> BackupFailure {
    match error {
        BackupError::NotABackup => BackupFailure::NotABackup,
        BackupError::UnknownRecordKind(_) => BackupFailure::UnknownRecords,
        BackupError::InvalidRecord(_) | BackupError::Contract(_) => BackupFailure::Damaged,
        BackupError::RepeatedKey(_) => BackupFailure::RepeatedItem,
        BackupError::NoCategory => BackupFailure::TooFewCategories,
        BackupError::Store(_) => BackupFailure::Unexpected,
        BackupError::Container(container_error) => match container_error {
            ContainerError::Io(io_error) if io_error.kind() == ErrorKind::UnexpectedEof => BackupFailure::Incomplete,
            ContainerError::Io(_) | ContainerError::InvalidManifest { .. } | ContainerError::InvalidRecordLine => {
                BackupFailure::Damaged
            }
            ContainerError::Empty | ContainerError::CountMismatch { .. } => BackupFailure::Incomplete,
            ContainerError::UnknownKind { .. } => BackupFailure::NotABackup,
            ContainerError::UnsupportedFormatVersion { .. } => BackupFailure::NewerVersion,
            ContainerError::Unserializable(_) => BackupFailure::Unexpected,
        },
    }
}

fn refused(error: &BackupError) -> FacadeError {
    FacadeError::BackupRefused {
        failure: failure_of(error),
        detail: format!("{error:?}"),
    }
}

/// Told apart before reading, because the decoder reports a foreign file and a damaged one alike.
fn check_is_gzip(compressed: &mut impl BufRead) -> Result<(), FacadeError> {
    let first_bytes = compressed.fill_buf().map_err(|error| FacadeError::FileUnreadable {
        detail: error.to_string(),
    })?;
    let failure = if first_bytes.len() < GZIP_MAGIC.len() {
        BackupFailure::Incomplete
    } else if first_bytes.starts_with(&GZIP_MAGIC) {
        return Ok(());
    } else {
        BackupFailure::NotABackup
    };
    Err(FacadeError::BackupRefused {
        failure,
        detail: String::from("the file is not gzip"),
    })
}

#[uniffi::export]
impl KanshiCore {
    /// # Errors
    /// When the release identity is invalid or the file cannot be written.
    pub fn export_backup(
        &self,
        file_path: String,
        release_label: String,
        release_number: u64,
    ) -> Result<(), FacadeError> {
        let release = ReleaseIdentity {
            release_label: ReleaseLabel::try_from(release_label).map_err(|error| FacadeError::InvalidArgument {
                detail: format!("{error:?}"),
            })?,
            written_by_release_number: NonZeroU64::new(release_number).ok_or_else(|| FacadeError::InvalidArgument {
                detail: String::from("the release number is zero"),
            })?,
        };
        export_backup(&mut self.locked_connection(), &release, Path::new(&file_path)).map_err(|error| refused(&error))
    }

    /// # Errors
    /// When the file is unreadable or is not a valid backup; the store is then unchanged.
    pub fn restore_backup(&self, file_path: String) -> Result<(), FacadeError> {
        let mut compressed = open_compressed(&file_path)?;
        check_is_gzip(&mut compressed)?;
        restore_backup(&mut self.locked_connection(), compressed).map_err(|error| refused(&error))
    }
}
