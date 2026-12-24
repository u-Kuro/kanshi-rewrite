//! Restore: the whole file is read and checked first, then everything is replaced in one transaction.
use std::collections::HashSet;
use std::hash::Hash;
use std::io::Read;
use std::mem::discriminant;

use rusqlite::Connection;
use serde::de::DeserializeOwned;
use serde_json::value::RawValue;

use super::BackupError;
use super::backup_snapshot::{
    AIRING_USER_STATE_KIND, BackupSnapshot, CATEGORY_KIND, CUSTOM_DISLIKE_KIND, FEATURE_SELECTION_KIND, SETTING_KIND,
};
use crate::kernel::container::ContainerReader;
use crate::kernel::contracts::ContainerKind;
use crate::kernel::storage::run_write_transaction;
use crate::slices::airing::replace_airing_user_states;
use crate::slices::algorithm_filter::replace_algorithm_filter_records;
use crate::slices::categories::replace_category_records;
use crate::slices::custom_dislikes::replace_custom_dislikes;
use crate::slices::settings::replace_setting_entries;

/// # Errors
/// The file is not a valid backup or the store fails; nothing is changed then.
pub fn restore_backup(connection: &mut Connection, compressed: impl Read) -> Result<(), BackupError> {
    let snapshot = read_backup(compressed)?;
    run_write_transaction(connection, |transaction| {
        replace_category_records(transaction, &snapshot.categories)?;
        replace_custom_dislikes(transaction, &snapshot.custom_dislikes)?;
        replace_algorithm_filter_records(transaction, &snapshot.feature_selections)?;
        replace_setting_entries(transaction, &snapshot.settings)?;
        // A backup made by the web never holds this kind, so it must not clear what the phone keeps.
        if !snapshot.airing_user_states.is_empty() {
            replace_airing_user_states(transaction, &snapshot.airing_user_states)?;
        }
        Ok(())
    })
}

fn read_backup(compressed: impl Read) -> Result<BackupSnapshot, BackupError> {
    let reader = ContainerReader::open(compressed)?;
    if reader.manifest().kind != ContainerKind::Backup {
        return Err(BackupError::NotABackup);
    }
    let mut snapshot = BackupSnapshot::default();
    reader.for_each_record(|kind, record| match kind {
        CATEGORY_KIND => keep(&mut snapshot.categories, CATEGORY_KIND, record),
        CUSTOM_DISLIKE_KIND => keep(&mut snapshot.custom_dislikes, CUSTOM_DISLIKE_KIND, record),
        FEATURE_SELECTION_KIND => keep(&mut snapshot.feature_selections, FEATURE_SELECTION_KIND, record),
        SETTING_KIND => keep(&mut snapshot.settings, SETTING_KIND, record),
        AIRING_USER_STATE_KIND => keep(&mut snapshot.airing_user_states, AIRING_USER_STATE_KIND, record),
        unknown => Err(BackupError::UnknownRecordKind(unknown.to_owned())),
    })?;
    if snapshot.categories.is_empty() {
        return Err(BackupError::NoCategory);
    }
    require_unique(
        CATEGORY_KIND,
        snapshot.categories.iter().map(|category| category.category_id.as_str()),
    )?;
    require_unique(
        AIRING_USER_STATE_KIND,
        snapshot.airing_user_states.iter().map(|state| state.media_id),
    )?;
    require_unique(
        CUSTOM_DISLIKE_KIND,
        snapshot
            .custom_dislikes
            .iter()
            .map(|dislike| discriminant(&dislike.field())),
    )?;
    require_unique(
        FEATURE_SELECTION_KIND,
        snapshot
            .feature_selections
            .iter()
            .map(|selection| discriminant(&selection.feature_name)),
    )?;
    require_unique(SETTING_KIND, snapshot.settings.iter().map(discriminant))?;
    Ok(snapshot)
}

fn keep<Record: DeserializeOwned>(
    records: &mut Vec<Record>,
    kind: &'static str,
    record: &RawValue,
) -> Result<(), BackupError> {
    records.push(serde_json::from_str(record.get()).map_err(|_| BackupError::InvalidRecord(kind))?);
    Ok(())
}

fn require_unique<Key: Hash + Eq>(kind: &'static str, mut keys: impl Iterator<Item = Key>) -> Result<(), BackupError> {
    let mut seen = HashSet::new();
    if keys.all(|key| seen.insert(key)) {
        Ok(())
    } else {
        Err(BackupError::RepeatedKey(kind))
    }
}
