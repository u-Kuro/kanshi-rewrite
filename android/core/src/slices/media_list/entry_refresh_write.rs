//! Writes one refresh answer in one transaction, so the catalog and the list never disagree about it
//! (D72 rule 8; the web `entry_refresh_write.ts`).
use rusqlite::Connection;

use super::entry_refresh_fetch::RefreshedEntries;
use crate::kernel::storage::run_write_transaction;
use crate::slices::catalog::patch_media_entries_in;
use crate::slices::user_list::{UserListChanges, apply_user_list_changes_in};

/// The list part is written only over the signed-in user's own stored list; `None` leaves the list
/// alone. True means the list part was written.
///
/// # Errors
/// The store fails; nothing is written then.
pub fn write_entry_refresh(
    connection: &mut Connection,
    refreshed: &RefreshedEntries,
    signed_in_username: Option<&str>,
) -> rusqlite::Result<bool> {
    run_write_transaction(connection, |transaction| {
        patch_media_entries_in(transaction, &refreshed.patches)?;
        signed_in_username.map_or(Ok(false), |username| {
            apply_user_list_changes_in(
                transaction,
                &UserListChanges {
                    expected_username: Some(username),
                    entries: &refreshed.list_entries,
                    removed_media_ids: &refreshed.unlisted_media_ids,
                },
            )
        })
    })
}
