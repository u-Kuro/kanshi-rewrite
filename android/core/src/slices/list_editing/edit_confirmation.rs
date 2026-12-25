//! Edits are compared with a refetched list a little after they were saved. The platform runs the
//! timer and the refetch; what they mean is decided here.
use std::collections::{BTreeMap, BTreeSet};

use super::list_entry_change::ListEntryChange;
use crate::slices::catalog::MediaId;
use crate::slices::user_list::UserListEntry;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum EditedField {
    ListStatus,
    Score,
    Progress,
    ProgressVolumes,
}

impl EditedField {
    fn is_equal_in(self, left: &UserListEntry, right: &UserListEntry) -> bool {
        match self {
            Self::ListStatus => left.list_status == right.list_status,
            Self::Score => left.score == right.score,
            Self::Progress => left.progress == right.progress,
            Self::ProgressVolumes => left.progress_volumes == right.progress_volumes,
        }
    }
}

/// The newest answer for one entry and every field edited since that entry was last compared.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfirmedEdit {
    pub saved_entry: UserListEntry,
    pub field_names: BTreeSet<EditedField>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ListEditDifference {
    pub media_id: MediaId,
    pub field_names: Vec<EditedField>,
}

/// What to do after a refetch.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct CheckedEdits {
    /// Saved while the list was on its way, so newer than the list: store these over it again.
    pub entries_to_store_again: Vec<UserListEntry>,
    pub differences: Vec<ListEditDifference>,
}

#[derive(Debug, Default)]
pub struct EditConfirmation {
    unchecked_edits: BTreeMap<MediaId, ConfirmedEdit>,
}

fn edited_fields(change: &ListEntryChange) -> impl Iterator<Item = EditedField> {
    [
        change.list_status.map(|_| EditedField::ListStatus),
        change.score.map(|_| EditedField::Score),
        change.progress.map(|_| EditedField::Progress),
        change.progress_volumes.map(|_| EditedField::ProgressVolumes),
    ]
    .into_iter()
    .flatten()
}

impl EditConfirmation {
    /// Call with a saved mutation answer, then (re)start the window.
    pub fn add_saved_edit(&mut self, change: &ListEntryChange, saved_entry: UserListEntry) {
        let edit = self
            .unchecked_edits
            .entry(change.media_id)
            .or_insert_with(|| ConfirmedEdit {
                saved_entry,
                field_names: BTreeSet::new(),
            });
        edit.saved_entry = saved_entry;
        edit.field_names.extend(edited_fields(change));
    }

    /// The batch to compare with the list that is about to be fetched.
    #[must_use]
    pub fn has_unchecked_edits(&self) -> bool {
        !self.unchecked_edits.is_empty()
    }

    pub fn begin_check(&mut self) -> BTreeMap<MediaId, ConfirmedEdit> {
        std::mem::take(&mut self.unchecked_edits)
    }

    /// `fetched_entries` is `None` for a failed refetch: nothing is raised, the edit stands and the next
    /// normal refresh repairs the list. An entry edited again meanwhile hands its fields to the newer
    /// edit, which the next check compares.
    pub fn finish_check(
        &mut self,
        checked_edits: BTreeMap<MediaId, ConfirmedEdit>,
        fetched_entries: Option<&[UserListEntry]>,
    ) -> CheckedEdits {
        let entries_to_store_again = self.unchecked_edits.values().map(|edit| edit.saved_entry).collect();
        let mut settled_edits = Vec::new();
        for (media_id, checked_edit) in checked_edits {
            match self.unchecked_edits.get_mut(&media_id) {
                Some(newer_edit) => newer_edit.field_names.extend(checked_edit.field_names),
                None => settled_edits.push((media_id, checked_edit)),
            }
        }
        let differences = fetched_entries.map_or_else(Vec::new, |entries| differences_of(&settled_edits, entries));
        CheckedEdits {
            entries_to_store_again,
            differences,
        }
    }
}

/// Only edited fields count. An edited entry that is missing from the list differs in all of them.
fn differences_of(
    settled_edits: &[(MediaId, ConfirmedEdit)],
    fetched_entries: &[UserListEntry],
) -> Vec<ListEditDifference> {
    let fetched_by_media_id: BTreeMap<MediaId, &UserListEntry> =
        fetched_entries.iter().map(|entry| (entry.media_id, entry)).collect();
    settled_edits
        .iter()
        .filter_map(|(media_id, edit)| {
            let fetched_entry = fetched_by_media_id.get(media_id);
            let field_names: Vec<EditedField> = edit
                .field_names
                .iter()
                .copied()
                .filter(|field| !fetched_entry.is_some_and(|entry| field.is_equal_in(entry, &edit.saved_entry)))
                .collect();
            (!field_names.is_empty()).then_some(ListEditDifference {
                media_id: *media_id,
                field_names,
            })
        })
        .collect()
}
