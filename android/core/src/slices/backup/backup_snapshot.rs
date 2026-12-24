//! What a backup holds, with the record kind names of the web's `backup_record_kinds.ts`.
use rusqlite::Connection;

use super::BackupError;
use crate::slices::airing::{AiringUserState, read_airing_user_states};
use crate::slices::algorithm_filter::{AlgorithmFilterRecord, read_excluded_algorithm_features};
use crate::slices::categories::{CategoryRecord, read_category_records};
use crate::slices::custom_dislikes::{CustomDislikeRecord, read_custom_dislikes};
use crate::slices::settings::{SettingEntry, read_setting_entries};

pub(super) const CATEGORY_KIND: &str = "category";
pub(super) const CUSTOM_DISLIKE_KIND: &str = "custom_dislike";
pub(super) const FEATURE_SELECTION_KIND: &str = "feature_selection";
pub(super) const SETTING_KIND: &str = "setting";
/// Only the phone writes this kind; the web counts it and skips it.
pub(super) const AIRING_USER_STATE_KIND: &str = "airing_user_state";
pub(super) const BACKUP_FORMAT_VERSION: u8 = 1;

#[derive(Debug, Default, PartialEq)]
pub(super) struct BackupSnapshot {
    pub categories: Vec<CategoryRecord>,
    pub custom_dislikes: Vec<CustomDislikeRecord>,
    pub feature_selections: Vec<AlgorithmFilterRecord>,
    pub settings: Vec<SettingEntry>,
    pub airing_user_states: Vec<AiringUserState>,
}

/// Everything is read at one moment.
pub(super) fn read_snapshot(connection: &mut Connection) -> Result<BackupSnapshot, BackupError> {
    let transaction = connection.transaction()?;
    Ok(BackupSnapshot {
        categories: read_category_records(&transaction)?,
        custom_dislikes: read_custom_dislikes(&transaction)?,
        feature_selections: read_excluded_algorithm_features(&transaction)?
            .into_iter()
            .map(|feature_name| AlgorithmFilterRecord { feature_name })
            .collect(),
        settings: read_setting_entries(&transaction)?,
        airing_user_states: read_airing_user_states(&transaction)?,
    })
}
