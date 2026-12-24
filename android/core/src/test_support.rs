use std::io::Write;
use std::path::PathBuf;
use std::{env, fs, process};

use flate2::Compression;
use flate2::write::GzEncoder;
use serde_json::{Value, json};

/// The text of one golden file in contracts/fixtures, the same file the web tests read.
macro_rules! contract_fixture {
    ($file_name:literal) => {
        include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../contracts/fixtures/",
            $file_name
        ))
    };
}
pub(crate) use contract_fixture;

/// A folder of its own under the temp folder for one test, removed again when the test ends.
pub(crate) struct ScratchDirectory(PathBuf);

impl ScratchDirectory {
    /// The test name keeps tests apart; the process id keeps two test runs apart.
    pub(crate) fn new(test_name: &str) -> Self {
        let path = env::temp_dir().join(format!("kanshi-core-{test_name}-{}", process::id()));
        fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    pub(crate) fn file_path(&self, file_name: &str) -> PathBuf {
        self.0.join(file_name)
    }

    pub(crate) fn database_path(&self) -> PathBuf {
        self.file_path("store.sqlite")
    }
}

impl Drop for ScratchDirectory {
    fn drop(&mut self) {
        // A leftover temp folder is harmless, and drop has nowhere to report to.
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// The manifest of a shared fixture with other record counts.
pub(crate) fn initial_data_manifest(record_counts: &[(&str, u64)]) -> Value {
    let mut manifest: Value = serde_json::from_str(contract_fixture!("container_manifest_initial_data.json")).unwrap();
    manifest["record_counts"] = record_counts
        .iter()
        .map(|(kind, count)| ((*kind).to_owned(), Value::from(*count)))
        .collect::<serde_json::Map<_, _>>()
        .into();
    manifest
}

pub(crate) fn record_line(record_kind: &str, record: &Value) -> Value {
    json!({ "record_kind": record_kind, "record": record })
}

/// A container as bytes, without the checks of the writer, so that a test can make a bad one.
pub(crate) fn gzip_lines(lines: &[Value]) -> Vec<u8> {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    for line in lines {
        writeln!(encoder, "{line}").unwrap();
    }
    encoder.finish().unwrap()
}

pub(crate) fn open_scratch_store(scratch: &ScratchDirectory) -> rusqlite::Connection {
    match crate::database::open_store(&scratch.database_path()).unwrap() {
        crate::kernel::storage::OpenedStore::Ready(connection) => connection,
        crate::kernel::storage::OpenedStore::NewerRelease { found_version } => panic!("newer release {found_version}"),
    }
}
