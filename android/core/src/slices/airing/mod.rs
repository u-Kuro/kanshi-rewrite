//! Upcoming episodes, the releases they become and what the user did with them (D20).
mod airing_page_adapter;
mod airing_record;
mod airing_schedule_fetch;
mod airing_store;
mod airing_user_state;

#[cfg(test)]
mod airing_tests;

use rusqlite::Transaction;

pub use airing_record::{AiringScheduleRecord, AiringScope, StoredAiringRow};
pub use airing_schedule_fetch::{
    AiringFetchFailure, AiringScheduleFetch, CompletedAiringFetch, MAXIMUM_AIRING_ROWS_PER_REQUEST,
    airing_schedules_query,
};
pub use airing_store::{AiringRefreshError, read_airing_rows, refresh_airing_schedules, replace_airing_rows};
pub use airing_user_state::{
    AiringUserState, read_airing_user_states, replace_airing_user_states, save_airing_user_state,
};

/// # Errors
/// When `SQLite` refuses a statement.
pub fn create_airing_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    airing_store::create_airing_schedule_table(transaction)?;
    airing_user_state::create_airing_user_state_table(transaction)
}
