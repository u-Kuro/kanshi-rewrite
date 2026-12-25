use std::fs;

use crate::backup_exports::BackupFailure;
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;
use crate::test_support::ScratchDirectory;

const RELEASE_LABEL: &str = "2026.12.24.14.00";

fn failure_of_restoring(core: &KanshiCore, file_path: String, contents: &[u8]) -> BackupFailure {
    fs::write(&file_path, contents).unwrap();
    match core.restore_backup(file_path) {
        Err(FacadeError::BackupRefused { failure, .. }) => failure,
        outcome => panic!("expected a refused backup, got {outcome:?}"),
    }
}

#[test]
fn each_bad_file_has_its_own_failure() {
    let scratch = ScratchDirectory::new("backup-failures");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let backup = scratch.file("backup.gzip");
    core.export_backup(backup.clone(), RELEASE_LABEL.to_owned(), 1).unwrap();
    let exported = fs::read(&backup).unwrap();
    let bad = scratch.file("bad.gzip");
    let failure = |contents: &[u8]| failure_of_restoring(&core, bad.clone(), contents);
    assert_eq!(failure(b""), BackupFailure::Incomplete);
    assert_eq!(failure(b"not a container"), BackupFailure::NotABackup);
    assert_eq!(failure(&exported[..exported.len() / 2]), BackupFailure::Incomplete);
    assert_eq!(failure(&exported), BackupFailure::TooFewCategories);
}
