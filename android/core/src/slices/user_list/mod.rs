//! The signed-in user's list, replaced as a whole or changed one entry at a time.
mod user_list_chunk_adapter;
mod user_list_chunk_fetch;
mod user_list_entry_reading;
mod user_list_record;
mod user_list_refresh;
mod user_list_store;
mod user_list_tables;
mod user_update_check;

#[cfg(test)]
mod user_list_chunk_tests;
#[cfg(test)]
mod user_list_refresh_tests;
#[cfg(test)]
mod user_list_store_tests;

pub use user_list_chunk_adapter::{UserListChunk, UserListReport, adapt_user_list_chunk};
pub use user_list_chunk_fetch::{
    FetchedUserList, UserListFailureReason, UserListFetchFailure, UserListRequest, fetch_user_list, user_list_query,
};
pub use user_list_entry_reading::{read_percent_score, read_user_list_entry, read_whole_number};
pub use user_list_record::{MediaListStatus, StoredUserList, UserListEntry, UserListState};
pub use user_list_refresh::{UserListRefreshError, refresh_user_list};
pub use user_list_store::{
    UserListChanges, apply_user_list_changes_in, put_user_list_entry, read_user_list, replace_user_list,
};
pub use user_list_tables::{USER_LIST_ENTRY_TABLE, create_user_list_tables};
pub use user_update_check::{UserUpdateCheck, check_user_update, user_updated_at_query};
