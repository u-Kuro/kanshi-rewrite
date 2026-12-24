use std::{fmt, io};

use crate::kernel::contracts::ReleaseNumber;

#[derive(Debug)]
pub enum ContainerError {
    /// Reading or writing failed, which includes bytes that are not gzip or not UTF-8.
    Io(io::Error),
    Unserializable(serde_json::Error),
    Empty,
    InvalidManifest {
        written_by_release_number: Option<ReleaseNumber>,
    },
    UnknownKind {
        kind: String,
        written_by_release_number: ReleaseNumber,
    },
    UnsupportedFormatVersion {
        format_version: u32,
        written_by_release_number: ReleaseNumber,
    },
    InvalidRecordLine,
    CountMismatch {
        record_kind: String,
    },
}

impl fmt::Display for ContainerError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(error) => write!(formatter, "The file could not be read or written: {error}"),
            Self::Unserializable(error) => write!(formatter, "A record could not be written: {error}"),
            Self::Empty => formatter.write_str("The file has no manifest line"),
            Self::InvalidManifest { .. } => formatter.write_str("The first line is not a manifest"),
            Self::UnknownKind {
                kind,
                written_by_release_number,
            } => {
                write!(
                    formatter,
                    "Release {written_by_release_number} wrote a file of the unknown kind {kind}"
                )
            }
            Self::UnsupportedFormatVersion {
                format_version,
                written_by_release_number,
            } => write!(
                formatter,
                "Release {written_by_release_number} wrote format version {format_version}, which is not supported"
            ),
            Self::InvalidRecordLine => formatter.write_str("A record line needs record_kind and record"),
            Self::CountMismatch { record_kind } => {
                write!(
                    formatter,
                    "The number of {record_kind} records differs from the manifest"
                )
            }
        }
    }
}

impl std::error::Error for ContainerError {}

impl From<io::Error> for ContainerError {
    fn from(error: io::Error) -> Self {
        Self::Io(error)
    }
}
