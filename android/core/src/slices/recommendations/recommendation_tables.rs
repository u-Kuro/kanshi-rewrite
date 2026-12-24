//! The tables of the model output.
use rusqlite::Transaction;

use super::recommendation_record::RecommendationLevel;
use crate::kernel::storage::{json_text, media_id_column, one_of, real, required, strict_table, text};

pub const RECOMMENDATION_ENTRY_TABLE: &str = "recommendation_entry";
pub const RECOMMENDATION_SUMMARY_TABLE: &str = "recommendation_summary";
pub const AFFINITY_RANKING_TABLE: &str = "affinity_ranking";
pub const TITLE_ITEMS_TABLE: &str = "title_items";
pub const RECOMMENDATION_TABLES: [&str; 4] = [
    RECOMMENDATION_ENTRY_TABLE,
    RECOMMENDATION_SUMMARY_TABLE,
    AFFINITY_RANKING_TABLE,
    TITLE_ITEMS_TABLE,
];
/// The summary table holds one row, under this key.
pub const RECOMMENDATION_SUMMARY_KEY: &str = "current_summary";

fn media_id_key() -> String {
    format!("{} PRIMARY KEY", required(media_id_column("media_id")))
}

/// # Errors
/// `SQLite` refuses a statement.
pub fn create_recommendation_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    let entry = strict_table(
        RECOMMENDATION_ENTRY_TABLE,
        &[
            media_id_key(),
            required(real("predicted_score")),
            required(real("adjusted_score")),
            required(one_of("recommendation_level", RecommendationLevel::WIRE_NAMES)),
        ],
    );
    let summary = strict_table(
        RECOMMENDATION_SUMMARY_TABLE,
        &[
            format!(
                "{} PRIMARY KEY",
                required(one_of("summary_key", &[RECOMMENDATION_SUMMARY_KEY]))
            ),
            required(real("weighted_score_mode")),
            required(real("anime_popularity_mode")),
            required(real("manga_popularity_mode")),
            required(real("novel_popularity_mode")),
            real("recommendation_error"),
        ],
    );
    let ranking = strict_table(
        AFFINITY_RANKING_TABLE,
        &[
            format!("{} PRIMARY KEY", required(text("group_name"))),
            required(json_text("entries")),
        ],
    );
    let title_items = strict_table(TITLE_ITEMS_TABLE, &[media_id_key(), required(json_text("item_groups"))]);
    transaction.execute_batch(&[entry, summary, ranking, title_items].concat())
}
