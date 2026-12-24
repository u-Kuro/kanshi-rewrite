use std::fs;

use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;
use crate::test_support::ScratchDirectory;

const RELEASE_LABEL: &str = "2026.12.24.14.00";

#[test]
fn files_that_are_not_ours_are_refused() {
    let scratch = ScratchDirectory::new("refused");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let other_file = scratch.file("other.txt");
    fs::write(&other_file, "not a container").unwrap();
    assert!(matches!(
        core.import_initial_data(other_file.clone()),
        Err(FacadeError::ImportRefused { .. })
    ));
    assert!(!core.has_catalog().unwrap());
    assert!(matches!(
        core.restore_backup(other_file),
        Err(FacadeError::BackupRefused { .. })
    ));
    let missing = core.restore_backup(scratch.file("missing.gzip"));
    assert!(matches!(missing, Err(FacadeError::FileUnreadable { .. })));
}

#[test]
fn an_export_needs_a_release_number() {
    let scratch = ScratchDirectory::new("export");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let refused = core.export_backup(scratch.file("backup.gzip"), RELEASE_LABEL.to_owned(), 0);
    assert!(matches!(refused, Err(FacadeError::InvalidArgument { .. })));
}
