use crate::kernel::contracts::PercentScore;
use crate::slices::catalog::MediaId;
use crate::slices::user_list::{MediaListStatus, UserListEntry, read_percent_score, read_whole_number};

/// Only the fields present here are sent, so `AniList` keeps the others as they are.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ListEntryChange {
    pub media_id: MediaId,
    pub list_status: Option<MediaListStatus>,
    /// On the 100 point scale, whatever scoring method the user chose.
    pub score: Option<PercentScore>,
    /// Episodes or chapters.
    pub progress: Option<u32>,
    pub progress_volumes: Option<u32>,
}

/// What the drawer holds while the user edits. Number fields keep the typed text; an empty text leaves
/// the field as it is.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ListEntryDraft {
    pub list_status: Option<MediaListStatus>,
    pub score_text: String,
    pub progress_text: String,
    pub volumes_text: String,
}

impl ListEntryDraft {
    #[must_use]
    pub fn of(stored_entry: Option<&UserListEntry>) -> Self {
        stored_entry.map_or_else(Self::default, |entry| Self {
            list_status: Some(entry.list_status),
            score_text: entry.score.get().to_string(),
            progress_text: entry.progress.to_string(),
            volumes_text: entry.progress_volumes.to_string(),
        })
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct DraftReading {
    /// `None` when nothing differs from the stored entry or a text is not an allowed number: there is
    /// nothing to save.
    pub change: Option<ListEntryChange>,
    pub is_invalid: bool,
}

/// The new value of a number field: `Ok(None)` when it stays, `Err` when the text is not allowed.
fn read_changed_number<Value: Copy + PartialEq>(
    typed_text: &str,
    stored_value: Option<Value>,
    read_value: fn(&str) -> Option<Value>,
) -> Result<Option<Value>, ()> {
    if typed_text.trim().is_empty() {
        return Ok(None);
    }
    let typed_value = read_value(typed_text).ok_or(())?;
    Ok(Some(typed_value).filter(|value| stored_value != Some(*value)))
}

/// Only the fields that differ from the stored entry are sent.
#[must_use]
pub fn read_list_entry_draft(
    media_id: MediaId,
    stored_entry: Option<&UserListEntry>,
    draft: &ListEntryDraft,
) -> DraftReading {
    let score = read_changed_number(
        &draft.score_text,
        stored_entry.map(|entry| entry.score),
        read_percent_score,
    );
    let progress = read_changed_number(
        &draft.progress_text,
        stored_entry.map(|entry| entry.progress),
        read_whole_number,
    );
    let progress_volumes = read_changed_number(
        &draft.volumes_text,
        stored_entry.map(|entry| entry.progress_volumes),
        read_whole_number,
    );
    let (Ok(score), Ok(progress), Ok(progress_volumes)) = (score, progress, progress_volumes) else {
        return DraftReading {
            change: None,
            is_invalid: true,
        };
    };
    let list_status = draft
        .list_status
        .filter(|status| stored_entry.map(|entry| entry.list_status) != Some(*status));
    let change = ListEntryChange {
        media_id,
        list_status,
        score,
        progress,
        progress_volumes,
    };
    let has_nothing_to_save =
        list_status.is_none() && score.is_none() && progress.is_none() && progress_volumes.is_none();
    DraftReading {
        change: (!has_nothing_to_save).then_some(change),
        is_invalid: false,
    }
}
