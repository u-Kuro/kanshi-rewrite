use std::fs::{self, File};

use serde_json::{Value, json};

use super::*;
use crate::kernel::contracts::ContainerManifestLine;
use crate::test_support::{ScratchDirectory, contract_fixture, gzip_lines, initial_data_manifest, record_line};

const KIND: &str = "media_entry";

fn manifest_expecting(record_count: u64) -> ContainerManifestLine {
    serde_json::from_value(initial_data_manifest(&[(KIND, record_count)])).unwrap()
}

fn read_all(compressed: &[u8]) -> Result<Vec<String>, ContainerError> {
    let mut records = Vec::new();
    ContainerReader::open(compressed)?.for_each_record(|_, record| -> Result<(), ContainerError> {
        records.push(record.get().to_owned());
        Ok(())
    })?;
    Ok(records)
}

#[test]
fn reads_what_was_written_and_keeps_the_old_file_when_a_write_fails() {
    let scratch = ScratchDirectory::new("container");
    let path = scratch.file_path("backup.gzip");
    let records = [json!({ "a": 1 }), json!({ "a": 2 })];
    write_container_file(&path, &manifest_expecting(2), |writer| {
        records.iter().try_for_each(|record| writer.write_record(KIND, record))
    })
    .unwrap();

    // One record short of the manifest.
    let failed = write_container_file(&path, &manifest_expecting(2), |writer| {
        writer.write_record(KIND, &records[0])
    });
    assert!(matches!(failed, Err(ContainerError::CountMismatch { .. })));

    assert_eq!(
        read_all(&fs::read(&path).unwrap()).unwrap(),
        [r#"{"a":1}"#, r#"{"a":2}"#]
    );
    assert_eq!(fs::read_dir(path.parent().unwrap()).unwrap().count(), 1);
    assert!(File::open(&path).is_ok());
}

#[test]
fn names_the_release_of_a_file_it_cannot_read() {
    let newer: Value = serde_json::from_str(contract_fixture!("container_manifest_newer_format.json")).unwrap();
    assert!(matches!(
        read_all(&gzip_lines(&[newer])),
        Err(ContainerError::UnsupportedFormatVersion { format_version: 2, .. })
    ));
    let mut unknown = initial_data_manifest(&[]);
    unknown["kind"] = json!("poster");
    assert!(matches!(
        read_all(&gzip_lines(&[unknown])),
        Err(ContainerError::UnknownKind { .. })
    ));
}

#[test]
fn refuses_damaged_files() {
    let manifest = initial_data_manifest(&[(KIND, 1)]);
    let line = record_line(KIND, &json!({}));
    let too_many = gzip_lines(&[manifest.clone(), line.clone(), line.clone()]);
    let too_few = gzip_lines(std::slice::from_ref(&manifest));
    let mut cut_off = gzip_lines(&[manifest.clone(), line]);
    cut_off.truncate(cut_off.len() - 1);
    assert!(matches!(read_all(&too_many), Err(ContainerError::CountMismatch { .. })));
    assert!(matches!(read_all(&too_few), Err(ContainerError::CountMismatch { .. })));
    assert!(matches!(read_all(&cut_off), Err(ContainerError::Io(_))));
    assert!(matches!(
        read_all(manifest.to_string().as_bytes()),
        Err(ContainerError::Io(_))
    ));
    assert!(matches!(read_all(&gzip_lines(&[])), Err(ContainerError::Empty)));
    let extra_field = json!({ "record_kind": KIND, "record": {}, "note": 1 });
    assert!(matches!(
        read_all(&gzip_lines(&[manifest, extra_field])),
        Err(ContainerError::InvalidRecordLine)
    ));
}
