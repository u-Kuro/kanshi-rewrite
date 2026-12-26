//! The restore rules of the web's `backup_restore.test.ts` and `backup_import_validation.test.ts`.
use crate::slices::algorithm_filter::AlgorithmFilterRecord;
use std::fs::File;
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use serde_json::{Value, json};

use super::backup_snapshot::read_snapshot;
use super::{BackupError, ReleaseIdentity, export_backup, restore_backup};
use crate::kernel::container::write_container_file;
use crate::kernel::contracts::{
    ContainerKind, ContainerManifestLine, NonEmptyText, ReleaseLabel, ReleaseNumber, SupportedFormatVersion,
};
use crate::test_support::{ScratchDirectory, open_scratch_store};

fn release() -> ReleaseIdentity {
    ReleaseIdentity {
        release_label: ReleaseLabel::try_from("2026.12.23.11.00".to_owned()).unwrap(),
        written_by_release_number: ReleaseNumber::MIN,
    }
}

fn file_beside(scratch: &ScratchDirectory, name: &str) -> PathBuf {
    scratch.database_path().with_file_name(name)
}

/// A file as the web writes it.
fn write_file(path: &Path, kind: ContainerKind, records: &[(&str, Value)]) {
    let mut manifest = ContainerManifestLine {
        kind,
        format_version: SupportedFormatVersion::try_from(1).unwrap(),
        release_label: release().release_label,
        written_by_release_number: release().written_by_release_number,
        record_counts: std::collections::BTreeMap::new(),
        query_revision: None,
    };
    for (record_kind, _) in records {
        let record_kind = NonEmptyText::try_from((*record_kind).to_owned()).unwrap();
        *manifest.record_counts.entry(record_kind).or_default() += 1;
    }
    write_container_file::<BackupError>(path, &manifest, |writer| {
        records
            .iter()
            .try_for_each(|(record_kind, record)| Ok(writer.write_record(record_kind, record)?))
    })
    .unwrap();
}

fn restore(connection: &mut Connection, path: &Path) -> Result<(), BackupError> {
    restore_backup(connection, File::open(path).unwrap())
}

fn category(category_id: &str) -> (&'static str, Value) {
    let record = json!({ "category_id": category_id, "name": category_id, "position": 0, "hidden_media_ids": [5] });
    ("category", record)
}

fn setting(value: &str) -> (&'static str, Value) {
    ("setting", json!({ "entry_name": "color_scheme", "value": value }))
}

#[test]
fn a_backup_replaces_every_record_kind_with_what_it_holds() {
    let (source, target) = (
        ScratchDirectory::new("backup-source"),
        ScratchDirectory::new("backup-target"),
    );
    let (mut exporting, mut restoring) = (open_scratch_store(&source), open_scratch_store(&target));
    let dislike = json!({ "field_name": "licensed", "strength": "strong",
        "condition": { "condition_kind": "switch", "state": "yes" } });
    let feature = json!({ "feature_name": "genres", "is_excluded": false,
        "included_values": ["Action"], "excluded_values": ["Horror"] });
    let web_file = file_beside(&source, "web.gzip");
    write_file(
        &web_file,
        ContainerKind::Backup,
        &[
            category("kept"),
            ("custom_dislike", dislike),
            ("feature_selection", feature.clone()),
            setting("dark"),
        ],
    );
    let old_file = file_beside(&target, "old.gzip");
    write_file(
        &old_file,
        ContainerKind::Backup,
        &[category("replaced"), setting("light")],
    );
    restore(&mut exporting, &web_file).unwrap();
    restore(&mut restoring, &old_file).unwrap();

    let exported_file = file_beside(&source, "android.gzip");
    export_backup(&mut exporting, &release(), &exported_file).unwrap();
    restore(&mut restoring, &exported_file).unwrap();

    let restored = read_snapshot(&mut restoring).unwrap();
    assert_eq!(restored, read_snapshot(&mut exporting).unwrap());
    let chosen_values: AlgorithmFilterRecord = serde_json::from_value(feature).unwrap();
    assert_eq!(restored.feature_selections, [chosen_values]);
    assert_eq!(
        [
            restored.categories.len(),
            restored.custom_dislikes.len(),
            restored.feature_selections.len(),
            restored.settings.len(),
        ],
        [1; 4]
    );
}

#[test]
fn a_refused_file_changes_nothing() {
    let scratch = ScratchDirectory::new("backup-refused");
    let mut connection = open_scratch_store(&scratch);
    let good_file = file_beside(&scratch, "good.gzip");
    write_file(&good_file, ContainerKind::Backup, &[category("kept")]);
    restore(&mut connection, &good_file).unwrap();
    let stored = read_snapshot(&mut connection).unwrap();

    let backup = ContainerKind::Backup;
    let cases = [
        (ContainerKind::InitialData, vec![category("a")], "NotABackup"),
        (backup, vec![setting("dark")], "NoCategory"),
        (
            backup,
            vec![category("a"), setting("blue")],
            "InvalidRecord(\"setting\")",
        ),
        (backup, vec![category("a"), category("a")], "RepeatedKey(\"category\")"),
        (
            backup,
            vec![category("a"), setting("dark"), setting("light")],
            "RepeatedKey(\"setting\")",
        ),
        (
            backup,
            vec![category("a"), ("poster", json!({}))],
            "UnknownRecordKind(\"poster\")",
        ),
    ];
    let bad_file = file_beside(&scratch, "bad.gzip");
    for (kind, records, refusal) in cases {
        write_file(&bad_file, kind, &records);
        let error = restore(&mut connection, &bad_file).unwrap_err();
        assert_eq!(format!("{error:?}"), refusal);
    }
    std::fs::write(&bad_file, "not gzip").unwrap();
    let error = restore(&mut connection, &bad_file).unwrap_err();
    assert!(matches!(error, BackupError::Container(_)), "{error}");
    assert_eq!(read_snapshot(&mut connection).unwrap(), stored);
}
