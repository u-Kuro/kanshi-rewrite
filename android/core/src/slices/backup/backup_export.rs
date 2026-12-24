use std::path::Path;

use rusqlite::Connection;
use serde::Serialize;

use super::BackupError;
use super::backup_snapshot::{
    AIRING_USER_STATE_KIND, BACKUP_FORMAT_VERSION, BackupSnapshot, CATEGORY_KIND, CUSTOM_DISLIKE_KIND,
    FEATURE_SELECTION_KIND, SETTING_KIND, read_snapshot,
};
use crate::kernel::container::{RecordWriter, write_container_file};
use crate::kernel::contracts::{
    ContainerKind, ContainerManifestLine, NonEmptyText, ReleaseLabel, ReleaseNumber, SupportedFormatVersion,
};

/// Which release writes the backup; the app supplies it.
#[derive(Debug, Clone)]
pub struct ReleaseIdentity {
    pub release_label: ReleaseLabel,
    pub written_by_release_number: ReleaseNumber,
}

/// The file at `path` is either the whole new backup or what it was before.
///
/// # Errors
/// The store cannot be read or the file cannot be written.
pub fn export_backup(connection: &mut Connection, release: &ReleaseIdentity, path: &Path) -> Result<(), BackupError> {
    let snapshot = read_snapshot(connection)?;
    let manifest = manifest_of(&snapshot, release)?;
    write_container_file(path, &manifest, |writer| {
        write_records(writer, CATEGORY_KIND, &snapshot.categories)?;
        write_records(writer, CUSTOM_DISLIKE_KIND, &snapshot.custom_dislikes)?;
        write_records(writer, FEATURE_SELECTION_KIND, &snapshot.feature_selections)?;
        write_records(writer, SETTING_KIND, &snapshot.settings)?;
        write_records(writer, AIRING_USER_STATE_KIND, &snapshot.airing_user_states)
    })
}

fn manifest_of(snapshot: &BackupSnapshot, release: &ReleaseIdentity) -> Result<ContainerManifestLine, BackupError> {
    let record_counts = [
        (CATEGORY_KIND, snapshot.categories.len()),
        (CUSTOM_DISLIKE_KIND, snapshot.custom_dislikes.len()),
        (FEATURE_SELECTION_KIND, snapshot.feature_selections.len()),
        (SETTING_KIND, snapshot.settings.len()),
        (AIRING_USER_STATE_KIND, snapshot.airing_user_states.len()),
    ]
    .into_iter()
    .map(|(kind, count)| Ok((NonEmptyText::try_from(kind.to_owned())?, count as u64)))
    .collect::<Result<_, BackupError>>()?;
    Ok(ContainerManifestLine {
        kind: ContainerKind::Backup,
        format_version: SupportedFormatVersion::try_from(BACKUP_FORMAT_VERSION)?,
        release_label: release.release_label.clone(),
        written_by_release_number: release.written_by_release_number,
        record_counts,
        query_revision: None,
    })
}

fn write_records(writer: &mut RecordWriter, kind: &str, records: &[impl Serialize]) -> Result<(), BackupError> {
    records
        .iter()
        .try_for_each(|record| Ok(writer.write_record(kind, record)?))
}
