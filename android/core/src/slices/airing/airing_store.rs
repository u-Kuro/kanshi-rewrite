//! The airing rows, which can be fetched from `AniList` again, and the refresh that keeps them.
use std::ops::DerefMut;

use rusqlite::{Connection, Row, Transaction, params};

use super::airing_record::{AiringScheduleRecord, AiringScope, StoredAiringRow};
use super::airing_schedule_fetch::{AiringFetchFailure, AiringScheduleFetch, CompletedAiringFetch};
use crate::kernel::anilist_request::Clock;
use crate::kernel::storage::{
    JsonColumn, count, integer_between, media_id_column, required, run_write_transaction, strict_table, timestamp,
};

/// # Errors
/// When `SQLite` refuses the statement.
pub fn create_airing_schedule_table(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    transaction.execute_batch(&strict_table(
        "airing_schedule",
        &[
            required(media_id_column("media_id")),
            required(count("episode")),
            required(integer_between("schedule_id", 1, u32::MAX)),
            required(integer_between("airing_at_seconds", 1, u32::MAX)),
            timestamp("fetched_at_ms"),
            integer_between("moved_from_seconds", 1, u32::MAX),
            "PRIMARY KEY (media_id, episode)".to_owned(),
        ],
    ))
}

/// Applies one completed fetch in one transaction: moved episodes are marked and upcoming episodes of
/// the scope that the fetch no longer lists are removed. Aired rows stay.
///
/// # Errors
/// When the store fails; it is then unchanged.
pub fn replace_airing_rows(
    connection: &mut Connection,
    records: &[AiringScheduleRecord],
    scope: AiringScope<'_>,
    fetched_at_ms: u64,
) -> rusqlite::Result<()> {
    run_write_transaction(connection, |transaction| {
        delete_unlisted_rows(transaction, records, scope, fetched_at_ms)?;
        put_rows(transaction, records, fetched_at_ms)
    })
}

fn delete_unlisted_rows(
    transaction: &Transaction<'_>,
    records: &[AiringScheduleRecord],
    scope: AiringScope<'_>,
    fetched_at_ms: u64,
) -> rusqlite::Result<()> {
    let listed_episodes: Vec<_> = records.iter().map(|record| (record.media_id, record.episode)).collect();
    transaction.execute(
        "DELETE FROM airing_schedule
         WHERE airing_at_seconds * 1000 > ?1
           AND (?2 IS NULL OR airing_at_seconds < ?2)
           AND (?3 IS NULL OR media_id IN (SELECT value FROM json_each(?3)))
           AND (media_id, episode) NOT IN (SELECT value ->> 0, value ->> 1 FROM json_each(?4))",
        params![
            fetched_at_ms,
            scope.airing_before_seconds,
            scope.media_ids.map(JsonColumn),
            JsonColumn(listed_episodes),
        ],
    )?;
    Ok(())
}

/// The moved mark stays until the episode moves again, so a refresh in the background does not clear it
/// unseen.
fn put_rows(
    transaction: &Transaction<'_>,
    records: &[AiringScheduleRecord],
    fetched_at_ms: u64,
) -> rusqlite::Result<()> {
    let mut statement = transaction.prepare(
        "INSERT INTO airing_schedule (media_id, episode, schedule_id, airing_at_seconds, fetched_at_ms)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (media_id, episode) DO UPDATE SET
           moved_from_seconds = CASE WHEN airing_at_seconds = excluded.airing_at_seconds
             THEN moved_from_seconds ELSE airing_at_seconds END,
           schedule_id = excluded.schedule_id,
           airing_at_seconds = excluded.airing_at_seconds,
           fetched_at_ms = excluded.fetched_at_ms",
    )?;
    records.iter().try_for_each(|record| {
        statement
            .execute(params![
                record.media_id,
                record.episode,
                record.schedule_id,
                record.airing_at_seconds,
                fetched_at_ms
            ])
            .map(drop)
    })
}

fn read_row(row: &Row<'_>) -> rusqlite::Result<StoredAiringRow> {
    Ok(StoredAiringRow {
        record: AiringScheduleRecord {
            media_id: row.get("media_id")?,
            episode: row.get("episode")?,
            schedule_id: row.get("schedule_id")?,
            airing_at_seconds: row.get("airing_at_seconds")?,
        },
        fetched_at_ms: row.get("fetched_at_ms")?,
        moved_from_seconds: row.get("moved_from_seconds")?,
    })
}

/// Every stored episode, soonest first.
///
/// # Errors
/// When the store fails.
pub fn read_airing_rows(connection: &Connection) -> rusqlite::Result<Vec<StoredAiringRow>> {
    connection
        .prepare("SELECT * FROM airing_schedule ORDER BY airing_at_seconds, media_id, episode")?
        .query_map([], read_row)?
        .collect()
}

#[derive(Debug)]
pub enum AiringRefreshError {
    Fetch(AiringFetchFailure),
    Store(rusqlite::Error),
}

/// Fetches the scope and stores it. A failed fetch leaves every stored row as it was. The store is
/// locked only after the fetch, so the network never blocks other readers.
///
/// # Errors
/// When the fetch or the store fails.
pub fn refresh_airing_schedules<Store: DerefMut<Target = Connection>>(
    fetch: &AiringScheduleFetch<'_>,
    scope: AiringScope<'_>,
    clock: &dyn Clock,
    log_error_messages: &mut dyn FnMut(&[String]),
    lock_store: impl FnOnce() -> Store,
) -> Result<CompletedAiringFetch, AiringRefreshError> {
    let completed = fetch
        .run(scope, log_error_messages)
        .map_err(AiringRefreshError::Fetch)?;
    replace_airing_rows(&mut lock_store(), &completed.records, scope, clock.now_milliseconds())
        .map_err(AiringRefreshError::Store)?;
    Ok(completed)
}
