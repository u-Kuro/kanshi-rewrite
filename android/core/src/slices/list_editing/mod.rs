//! Editing one entry of the signed-in user's list and checking that `AniList` kept the edit.
mod edit_confirmation;
mod list_entry_change;
mod save_list_entry;

#[cfg(test)]
mod list_editing_tests;

pub use edit_confirmation::{CheckedEdits, ConfirmedEdit, EditConfirmation, EditedField, ListEditDifference};
pub use list_entry_change::{DraftReading, ListEntryChange, ListEntryDraft, read_list_entry_draft};
pub use save_list_entry::{SaveListEntryResult, save_list_entry, save_list_entry_mutation};
