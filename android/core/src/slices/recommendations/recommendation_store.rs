//! The result of the last run, replaced and read as one picture, as `recommendation_store.ts`.
use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};
use serde::{Deserialize, Serialize};

use super::affinity_ranking::AffinityEntry;
use super::recommendation_build::{RecommendationBuild, RecommendationSummary};
use super::recommendation_record::RecommendationEntry;
use super::recommendation_tables::{
    AFFINITY_RANKING_TABLE, RECOMMENDATION_ENTRY_TABLE, RECOMMENDATION_SUMMARY_KEY, RECOMMENDATION_SUMMARY_TABLE,
    RECOMMENDATION_TABLES, TITLE_ITEMS_TABLE,
};
use super::title_items::TitleItems;
use crate::kernel::storage::{JsonColumn, RowInserter, run_write_transaction};
use crate::slices::catalog::MediaId;

#[derive(Debug, PartialEq)]
pub struct StoredRanking {
    pub group_name: String,
    pub entries: Vec<AffinityEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct StoredGroupItems {
    pub group_name: String,
    pub item_names: Vec<String>,
}

/// No summary means no run has been stored.
#[derive(Debug)]
pub struct StoredRecommendations {
    pub summary: Option<RecommendationSummary>,
    /// In media id order.
    pub entries: Vec<RecommendationEntry>,
    /// In group name order.
    pub rankings: Vec<StoredRanking>,
}

#[must_use]
pub fn stored_groups_of(items: &TitleItems) -> Vec<StoredGroupItems> {
    items
        .groups
        .iter()
        .map(|group| StoredGroupItems {
            group_name: group.group.name().to_owned(),
            item_names: group.item_names.clone(),
        })
        .collect()
}

/// The whole last run goes and the new one is written, or nothing changes.
///
/// # Errors
/// `SQLite` refuses a row, such as a media id listed twice or a score that is not a number.
pub fn replace_recommendations(connection: &mut Connection, build: &RecommendationBuild<'_>) -> rusqlite::Result<()> {
    run_write_transaction(connection, |transaction| {
        for table in RECOMMENDATION_TABLES {
            transaction.execute(&format!("DELETE FROM {table}"), [])?;
        }
        insert_summary(transaction, &build.summary)?;
        insert_entries(transaction, &build.records)?;
        insert_rankings(transaction, build)?;
        insert_title_items(transaction, &build.title_items)
    })
}

fn insert_summary(transaction: &Transaction<'_>, summary: &RecommendationSummary) -> rusqlite::Result<()> {
    RowInserter::new(transaction, RECOMMENDATION_SUMMARY_TABLE).insert(&[
        ("summary_key", &RECOMMENDATION_SUMMARY_KEY),
        ("weighted_score_mode", &summary.weighted_score_mode),
        ("anime_popularity_mode", &summary.anime_popularity_mode),
        ("manga_popularity_mode", &summary.manga_popularity_mode),
        ("novel_popularity_mode", &summary.novel_popularity_mode),
        ("recommendation_error", &summary.recommendation_error),
    ])
}

fn insert_entries(transaction: &Transaction<'_>, entries: &[RecommendationEntry]) -> rusqlite::Result<()> {
    let mut inserter = RowInserter::new(transaction, RECOMMENDATION_ENTRY_TABLE);
    for entry in entries {
        inserter.insert(&[
            ("media_id", &entry.media_id),
            ("predicted_score", &entry.predicted_score),
            ("adjusted_score", &entry.adjusted_score),
            ("recommendation_level", &entry.level),
        ])?;
    }
    Ok(())
}

fn insert_rankings(transaction: &Transaction<'_>, build: &RecommendationBuild<'_>) -> rusqlite::Result<()> {
    let mut inserter = RowInserter::new(transaction, AFFINITY_RANKING_TABLE);
    for ranking in &build.rankings {
        inserter.insert(&[
            ("group_name", &ranking.group_name),
            ("entries", &JsonColumn(&ranking.entries)),
        ])?;
    }
    Ok(())
}

fn insert_title_items(transaction: &Transaction<'_>, title_items: &[TitleItems]) -> rusqlite::Result<()> {
    let mut inserter = RowInserter::new(transaction, TITLE_ITEMS_TABLE);
    for items in title_items {
        inserter.insert(&[
            ("media_id", &items.media_id),
            ("item_groups", &JsonColumn(stored_groups_of(items))),
        ])?;
    }
    Ok(())
}

fn read_summary(connection: &Connection) -> rusqlite::Result<Option<RecommendationSummary>> {
    connection
        .query_row(&format!("SELECT * FROM {RECOMMENDATION_SUMMARY_TABLE}"), [], |row| {
            Ok(RecommendationSummary {
                weighted_score_mode: row.get("weighted_score_mode")?,
                anime_popularity_mode: row.get("anime_popularity_mode")?,
                manga_popularity_mode: row.get("manga_popularity_mode")?,
                novel_popularity_mode: row.get("novel_popularity_mode")?,
                recommendation_error: row.get("recommendation_error")?,
            })
        })
        .optional()
}

fn read_ordered<Record>(
    connection: &Connection,
    table: &str,
    key_column: &str,
    record_of: impl FnMut(&Row<'_>) -> rusqlite::Result<Record>,
) -> rusqlite::Result<Vec<Record>> {
    connection
        .prepare(&format!("SELECT * FROM {table} ORDER BY {key_column}"))?
        .query_map([], record_of)?
        .collect()
}

/// The summary, entries and rankings of one run.
///
/// # Errors
/// `SQLite` fails, or a stored value cannot be read.
pub fn read_recommendations(connection: &Connection) -> rusqlite::Result<StoredRecommendations> {
    // One read transaction, so the three reads see the same run.
    let snapshot = connection.unchecked_transaction()?;
    Ok(StoredRecommendations {
        summary: read_summary(&snapshot)?,
        entries: read_ordered(&snapshot, RECOMMENDATION_ENTRY_TABLE, "media_id", |row| {
            Ok(RecommendationEntry {
                media_id: row.get("media_id")?,
                predicted_score: row.get("predicted_score")?,
                adjusted_score: row.get("adjusted_score")?,
                level: row.get("recommendation_level")?,
            })
        })?,
        rankings: read_affinity_rankings(&snapshot)?,
    })
}

/// In group name order.
///
/// # Errors
/// `SQLite` fails, or a stored value cannot be read.
pub fn read_affinity_rankings(connection: &Connection) -> rusqlite::Result<Vec<StoredRanking>> {
    read_ordered(connection, AFFINITY_RANKING_TABLE, "group_name", |row| {
        Ok(StoredRanking {
            group_name: row.get("group_name")?,
            entries: row.get::<_, JsonColumn<Vec<AffinityEntry>>>("entries")?.0,
        })
    })
}

/// Read one title at a time, as the pool is large; none when the stored run had nothing for it.
///
/// # Errors
/// `SQLite` fails, or the stored text cannot be read.
pub fn read_title_items(connection: &Connection, media_id: MediaId) -> rusqlite::Result<Option<Vec<StoredGroupItems>>> {
    connection
        .query_row(
            &format!("SELECT item_groups FROM {TITLE_ITEMS_TABLE} WHERE media_id = ?1"),
            params![media_id],
            |row| Ok(row.get::<_, JsonColumn<Vec<StoredGroupItems>>>(0)?.0),
        )
        .optional()
}
