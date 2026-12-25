use std::fs::File;
use std::io::BufReader;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use kanshi_core::database::open_store;
use kanshi_core::kernel::storage::OpenedStore;
use kanshi_core::slices::catalog::{has_media_entries, import_initial_data};
use rusqlite::Connection;

use crate::facade_error::FacadeError;

#[derive(Debug, PartialEq, Eq, uniffi::Record)]
pub struct SkippedRecordCount {
    pub reason: String,
    pub count: u64,
}

/// One open store. Every call holds the lock, so store work never runs in parallel.
#[derive(uniffi::Object)]
pub struct KanshiCore {
    connection: Mutex<Connection>,
}

pub(crate) fn open_compressed(file_path: &str) -> Result<BufReader<File>, FacadeError> {
    File::open(file_path)
        .map(BufReader::new)
        .map_err(|error| FacadeError::FileUnreadable {
            detail: error.to_string(),
        })
}

impl KanshiCore {
    /// A panic rolls its transaction back, so the connection stays usable after one.
    pub(crate) fn locked_connection(&self) -> MutexGuard<'_, Connection> {
        self.connection.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[uniffi::export]
impl KanshiCore {
    /// # Errors
    /// When the store cannot be opened or a newer release wrote it.
    #[uniffi::constructor]
    pub fn open(database_path: String) -> Result<Arc<Self>, FacadeError> {
        match open_store(Path::new(&database_path)) {
            Ok(OpenedStore::Ready(connection)) => Ok(Arc::new(Self {
                connection: Mutex::new(connection),
            })),
            Ok(OpenedStore::NewerRelease { found_version }) => Err(FacadeError::NewerRelease { found_version }),
            Err(error) => Err(FacadeError::Store {
                detail: format!("{error:?}"),
            }),
        }
    }

    /// False until initial data has been loaded once.
    ///
    /// # Errors
    /// When the store cannot be read.
    pub fn has_catalog(&self) -> Result<bool, FacadeError> {
        Ok(has_media_entries(&self.locked_connection())?)
    }

    /// # Errors
    /// When the file is unreadable or is not valid initial data; the store is then unchanged.
    pub fn import_initial_data(&self, file_path: String) -> Result<Vec<SkippedRecordCount>, FacadeError> {
        let compressed = open_compressed(&file_path)?;
        let report = import_initial_data(&mut self.locked_connection(), compressed).map_err(|error| {
            FacadeError::ImportRefused {
                detail: format!("{error:?}"),
            }
        })?;
        Ok(report
            .skipped_record_counts
            .into_iter()
            .map(|(reason, count)| SkippedRecordCount { reason, count })
            .collect())
    }
}
