use kanshi_core::kernel::anilist_request::QueryDocumentError;
use std::fmt;

use crate::backup_exports::BackupFailure;
use crate::category_exports::CategoryRefusal;

/// `detail` is for the log; the app words its own message from the variant.
#[derive(Debug, uniffi::Error)]
pub enum FacadeError {
    /// The store was written by a newer release, so this one leaves it untouched.
    NewerRelease {
        found_version: u32,
    },
    Store {
        detail: String,
    },
    FileUnreadable {
        detail: String,
    },
    ImportRefused {
        detail: String,
    },
    BackupRefused {
        failure: BackupFailure,
        detail: String,
    },
    InvalidArgument {
        detail: String,
    },
    CategoryRefused {
        refusal: CategoryRefusal,
    },
    /// The recommendation run could not build a ranking; the old one stays.
    RunFailed {
        detail: String,
    },
}

impl fmt::Display for FacadeError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NewerRelease { found_version } => {
                write!(formatter, "the store has the newer version {found_version}")
            }
            Self::Store { detail } => write!(formatter, "the store failed: {detail}"),
            Self::FileUnreadable { detail } => write!(formatter, "the file is unreadable: {detail}"),
            Self::ImportRefused { detail } => write!(formatter, "the import was refused: {detail}"),
            Self::BackupRefused { detail, .. } => write!(formatter, "the backup was refused: {detail}"),
            Self::InvalidArgument { detail } => write!(formatter, "invalid argument: {detail}"),
            Self::CategoryRefused { refusal } => write!(formatter, "the category change was refused: {refusal:?}"),
            Self::RunFailed { detail } => write!(formatter, "the recommendation run failed: {detail}"),
        }
    }
}

impl std::error::Error for FacadeError {}

impl From<rusqlite::Error> for FacadeError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Store {
            detail: error.to_string(),
        }
    }
}

pub(crate) fn invalid_argument(detail: &str) -> FacadeError {
    FacadeError::InvalidArgument {
        detail: detail.to_owned(),
    }
}

pub(crate) fn malformed_document(error: QueryDocumentError) -> FacadeError {
    FacadeError::Store {
        detail: format!("a committed query is malformed: {error:?}"),
    }
}
