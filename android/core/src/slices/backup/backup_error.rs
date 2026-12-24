use std::fmt;

use crate::kernel::container::ContainerError;
use crate::kernel::contracts::ContractViolation;

/// Why a backup was not written or not restored. The store is unchanged then.
#[derive(Debug)]
pub enum BackupError {
    Container(ContainerError),
    Store(rusqlite::Error),
    Contract(ContractViolation),
    NotABackup,
    UnknownRecordKind(String),
    InvalidRecord(&'static str),
    RepeatedKey(&'static str),
    NoCategory,
}

impl fmt::Display for BackupError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Container(error) => error.fmt(formatter),
            Self::Store(error) => write!(formatter, "The store failed: {error}"),
            Self::Contract(violation) => violation.fmt(formatter),
            Self::NotABackup => formatter.write_str("The file is not a backup"),
            Self::UnknownRecordKind(kind) => write!(formatter, "The file holds records of the unknown kind {kind}"),
            Self::InvalidRecord(kind) => write!(formatter, "A {kind} record is not valid"),
            Self::RepeatedKey(kind) => write!(formatter, "Two {kind} records share a key"),
            Self::NoCategory => formatter.write_str("A backup must hold at least one category"),
        }
    }
}

impl std::error::Error for BackupError {}

impl From<ContainerError> for BackupError {
    fn from(error: ContainerError) -> Self {
        Self::Container(error)
    }
}

impl From<rusqlite::Error> for BackupError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Store(error)
    }
}

impl From<ContractViolation> for BackupError {
    fn from(violation: ContractViolation) -> Self {
        Self::Contract(violation)
    }
}
