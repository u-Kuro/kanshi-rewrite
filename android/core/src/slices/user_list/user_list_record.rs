//! The records of the web app (`user_list_record.ts`).
use crate::kernel::contracts::{NonEmptyText, PercentScore};
use crate::kernel::storage::stored_enum;
use crate::slices::catalog::MediaId;

stored_enum!(MediaListStatus {
    Current = "CURRENT",
    Planning = "PLANNING",
    Completed = "COMPLETED",
    Dropped = "DROPPED",
    Paused = "PAUSED",
    Repeating = "REPEATING",
});

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UserListEntry {
    pub media_id: MediaId,
    pub list_status: MediaListStatus,
    /// 0 means not scored.
    pub score: PercentScore,
    pub progress: u32,
    pub progress_volumes: u32,
}

/// Whose list is stored, and the `User.updatedAt` value (seconds) it was fetched at.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UserListState {
    pub username: NonEmptyText,
    pub user_updated_at: u64,
}

/// No state means no list has been stored yet.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct StoredUserList {
    pub state: Option<UserListState>,
    pub entries: Vec<UserListEntry>,
}
