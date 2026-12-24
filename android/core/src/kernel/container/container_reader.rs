//! Reads line by line, so memory holds one record at a time.
use std::borrow::Cow;
use std::io::{BufRead, BufReader, Read};

use flate2::bufread::MultiGzDecoder;
use serde::Deserialize;
use serde::de::IntoDeserializer;
use serde::de::value::Error as ValueError;
use serde_json::value::RawValue;

use super::ContainerError;
use super::record_tally::RecordTally;
use crate::kernel::contracts::{ContainerHeader, ContainerKind, ContainerManifestLine, SupportedFormatVersion};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RecordLine<'line> {
    #[serde(borrow)]
    record_kind: Cow<'line, str>,
    #[serde(borrow)]
    record: &'line RawValue,
}

pub struct ContainerReader<Source: Read> {
    manifest: ContainerManifestLine,
    lines: BufReader<MultiGzDecoder<BufReader<Source>>>,
    line: String,
}

impl<Source: Read> ContainerReader<Source> {
    /// Reads and checks the manifest line.
    ///
    /// # Errors
    /// The file is unreadable, or its kind or format version is not one this release knows.
    pub fn open(compressed: Source) -> Result<Self, ContainerError> {
        let mut lines = BufReader::new(MultiGzDecoder::new(BufReader::new(compressed)));
        let mut line = String::new();
        if !read_line(&mut lines, &mut line)? {
            return Err(ContainerError::Empty);
        }
        let manifest = read_manifest(&line)?;
        Ok(Self { manifest, lines, line })
    }

    #[must_use]
    pub fn manifest(&self) -> &ContainerManifestLine {
        &self.manifest
    }

    /// Hands every record to `visit`, then checks the final counts against the manifest.
    ///
    /// # Errors
    /// The error of `visit`, a bad line or counts that differ. What `visit` did before is the caller's to undo.
    pub fn for_each_record<Failure: From<ContainerError>>(
        mut self,
        mut visit: impl FnMut(&str, &RawValue) -> Result<(), Failure>,
    ) -> Result<(), Failure> {
        let mut tally = RecordTally::new(&self.manifest);
        while read_line(&mut self.lines, &mut self.line)? {
            let record_line: RecordLine<'_> =
                serde_json::from_str(&self.line).map_err(|_| ContainerError::InvalidRecordLine)?;
            tally.register(&record_line.record_kind)?;
            visit(&record_line.record_kind, record_line.record)?;
        }
        Ok(tally.require_complete()?)
    }
}

/// False at the end of the file.
fn read_line(lines: &mut impl BufRead, line: &mut String) -> Result<bool, ContainerError> {
    line.clear();
    Ok(lines.read_line(line)? > 0)
}

fn read_manifest(line: &str) -> Result<ContainerManifestLine, ContainerError> {
    let header: ContainerHeader = serde_json::from_str(line).map_err(|_| ContainerError::InvalidManifest {
        written_by_release_number: None,
    })?;
    let written_by_release_number = header.written_by_release_number;
    let kind_deserializer = IntoDeserializer::<ValueError>::into_deserializer(header.kind.as_str());
    if ContainerKind::deserialize(kind_deserializer).is_err() {
        return Err(ContainerError::UnknownKind {
            kind: header.kind,
            written_by_release_number,
        });
    }
    let format_version = header.format_version.get();
    if u8::try_from(format_version)
        .ok()
        .and_then(|version| SupportedFormatVersion::try_from(version).ok())
        .is_none()
    {
        return Err(ContainerError::UnsupportedFormatVersion {
            format_version,
            written_by_release_number,
        });
    }
    serde_json::from_str(line).map_err(|_| ContainerError::InvalidManifest {
        written_by_release_number: Some(written_by_release_number),
    })
}
