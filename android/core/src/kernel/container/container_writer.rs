//! Writes beside the target and renames over it only when the file is complete and on disk (ACID).
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};

use flate2::Compression;
use flate2::write::GzEncoder;
use serde::Serialize;

use super::ContainerError;
use super::record_tally::RecordTally;
use crate::kernel::contracts::ContainerManifestLine;

const PARTIAL_FILE_SUFFIX: &str = ".partial";
const LINE_FEED: &[u8] = b"\n";

#[derive(Serialize)]
struct RecordLine<'record, Record: Serialize> {
    record_kind: &'record str,
    record: &'record Record,
}

pub struct RecordWriter {
    encoder: GzEncoder<BufWriter<File>>,
    tally: RecordTally,
}

impl RecordWriter {
    /// # Errors
    /// The manifest expects no further record of this kind, or writing fails.
    pub fn write_record(&mut self, record_kind: &str, record: &impl Serialize) -> Result<(), ContainerError> {
        self.tally.register(record_kind)?;
        self.write_line(&RecordLine { record_kind, record })
    }

    fn write_line(&mut self, line: &impl Serialize) -> Result<(), ContainerError> {
        serde_json::to_writer(&mut self.encoder, line).map_err(ContainerError::Unserializable)?;
        Ok(self.encoder.write_all(LINE_FEED)?)
    }

    fn finish(self) -> Result<(), ContainerError> {
        self.tally.require_complete()?;
        let file = self
            .encoder
            .finish()?
            .into_inner()
            .map_err(std::io::IntoInnerError::into_error)?;
        Ok(file.sync_all()?)
    }
}

/// Replaces `path` with a complete container, or leaves it as it was.
///
/// # Errors
/// The error of `write_records`, counts that differ from the manifest, or writing fails.
pub fn write_container_file<Failure: From<ContainerError>>(
    path: &Path,
    manifest: &ContainerManifestLine,
    write_records: impl FnOnce(&mut RecordWriter) -> Result<(), Failure>,
) -> Result<(), Failure> {
    let partial_path = partial_path_of(path);
    let written = write_partial_file(&partial_path, manifest, write_records)
        .and_then(|()| Ok(replace_file(&partial_path, path)?));
    if written.is_err() {
        // The failure being reported matters more than a leftover that the next write replaces.
        let _ = fs::remove_file(&partial_path);
    }
    written
}

fn partial_path_of(path: &Path) -> PathBuf {
    let mut partial_path = OsString::from(path);
    partial_path.push(PARTIAL_FILE_SUFFIX);
    partial_path.into()
}

fn write_partial_file<Failure: From<ContainerError>>(
    partial_path: &Path,
    manifest: &ContainerManifestLine,
    write_records: impl FnOnce(&mut RecordWriter) -> Result<(), Failure>,
) -> Result<(), Failure> {
    let file = File::create(partial_path).map_err(ContainerError::Io)?;
    let mut writer = RecordWriter {
        encoder: GzEncoder::new(BufWriter::new(file), Compression::default()),
        tally: RecordTally::new(manifest),
    };
    writer.write_line(manifest)?;
    write_records(&mut writer)?;
    Ok(writer.finish()?)
}

fn replace_file(partial_path: &Path, path: &Path) -> Result<(), ContainerError> {
    fs::rename(partial_path, path)?;
    sync_parent_folder(path)
}

/// The rename is durable only once its folder is on disk. Windows cannot open a folder this way.
#[cfg(unix)]
fn sync_parent_folder(path: &Path) -> Result<(), ContainerError> {
    if let Some(folder) = path.parent().filter(|folder| !folder.as_os_str().is_empty()) {
        File::open(folder)?.sync_all()?;
    }
    Ok(())
}

#[cfg(not(unix))]
#[expect(clippy::unnecessary_wraps, reason = "the Unix form of this function can fail")]
fn sync_parent_folder(_: &Path) -> Result<(), ContainerError> {
    Ok(())
}
