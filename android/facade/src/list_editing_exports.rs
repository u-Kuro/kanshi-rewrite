//! What the list drawer shows and accepts for one media.
use kanshi_core::slices::catalog::MediaId;
use kanshi_core::slices::list_editing::{ListEntryDraft, read_list_entry_draft};
use kanshi_core::slices::user_list::{MediaListStatus, UserListEntry, read_user_list};
use rusqlite::Connection;

use crate::category_exports::parse_media_id;
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum ListStatusKind {
    Current,
    Planning,
    Completed,
    Dropped,
    Paused,
    Repeating,
}

impl From<MediaListStatus> for ListStatusKind {
    fn from(status: MediaListStatus) -> Self {
        match status {
            MediaListStatus::Current => Self::Current,
            MediaListStatus::Planning => Self::Planning,
            MediaListStatus::Completed => Self::Completed,
            MediaListStatus::Dropped => Self::Dropped,
            MediaListStatus::Paused => Self::Paused,
            MediaListStatus::Repeating => Self::Repeating,
        }
    }
}

impl From<ListStatusKind> for MediaListStatus {
    fn from(kind: ListStatusKind) -> Self {
        match kind {
            ListStatusKind::Current => Self::Current,
            ListStatusKind::Planning => Self::Planning,
            ListStatusKind::Completed => Self::Completed,
            ListStatusKind::Dropped => Self::Dropped,
            ListStatusKind::Paused => Self::Paused,
            ListStatusKind::Repeating => Self::Repeating,
        }
    }
}

/// Number fields hold the typed text; an empty text leaves the field as it is.
#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct ListDraftItem {
    pub list_status: Option<ListStatusKind>,
    pub score_text: String,
    pub progress_text: String,
    pub volumes_text: String,
}

impl From<ListEntryDraft> for ListDraftItem {
    fn from(draft: ListEntryDraft) -> Self {
        Self {
            list_status: draft.list_status.map(ListStatusKind::from),
            score_text: draft.score_text,
            progress_text: draft.progress_text,
            volumes_text: draft.volumes_text,
        }
    }
}

impl From<ListDraftItem> for ListEntryDraft {
    fn from(item: ListDraftItem) -> Self {
        Self {
            list_status: item.list_status.map(MediaListStatus::from),
            score_text: item.score_text,
            progress_text: item.progress_text,
            volumes_text: item.volumes_text,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Record)]
pub struct ListDraftCheck {
    pub can_save: bool,
    pub is_invalid: bool,
}

pub(crate) fn read_stored_entry(
    connection: &mut Connection,
    media_id: MediaId,
) -> rusqlite::Result<Option<UserListEntry>> {
    let stored_list = read_user_list(connection)?;
    Ok(stored_list.entries.into_iter().find(|entry| entry.media_id == media_id))
}

#[uniffi::export]
impl KanshiCore {
    /// The draft the drawer opens with; all empty for a media that is not on the list.
    ///
    /// # Errors
    /// The media id is zero or the store fails.
    pub fn read_list_draft(&self, media_id: u32) -> Result<ListDraftItem, FacadeError> {
        let media_id = parse_media_id(media_id)?;
        let stored_entry = read_stored_entry(&mut self.locked_connection(), media_id)?;
        Ok(ListEntryDraft::of(stored_entry.as_ref()).into())
    }

    /// # Errors
    /// The media id is zero or the store fails.
    pub fn check_list_draft(&self, media_id: u32, draft: ListDraftItem) -> Result<ListDraftCheck, FacadeError> {
        let media_id = parse_media_id(media_id)?;
        let stored_entry = read_stored_entry(&mut self.locked_connection(), media_id)?;
        let reading = read_list_entry_draft(media_id, stored_entry.as_ref(), &draft.into());
        Ok(ListDraftCheck {
            can_save: reading.change.is_some(),
            is_invalid: reading.is_invalid,
        })
    }
}
