//! Replaces the stored list with a freshly read one (the web `user_list_refresh.ts`).
use std::ops::DerefMut;

use rusqlite::Connection;

use super::user_list_chunk_fetch::{FetchedUserList, UserListFetchFailure, UserListRequest, fetch_user_list};
use super::user_list_record::UserListState;
use super::user_list_store::replace_user_list;

#[derive(Debug)]
pub enum UserListRefreshError {
    Fetch(UserListFetchFailure),
    Store(rusqlite::Error),
}

/// A list that was not read completely is not written, and a failed write keeps the old list. The
/// store is locked only after the fetch, so the network never blocks other readers.
///
/// # Errors
/// When the fetch or the store fails.
pub fn refresh_user_list<Store: DerefMut<Target = Connection>>(
    request: &UserListRequest<'_>,
    lock_store: impl FnOnce() -> Store,
) -> Result<FetchedUserList, UserListRefreshError> {
    let fetched = fetch_user_list(request).map_err(UserListRefreshError::Fetch)?;
    let state = UserListState {
        username: request.username.clone(),
        user_updated_at: fetched.user_updated_at,
    };
    replace_user_list(&mut lock_store(), &state, &fetched.entries).map_err(UserListRefreshError::Store)?;
    Ok(fetched)
}
