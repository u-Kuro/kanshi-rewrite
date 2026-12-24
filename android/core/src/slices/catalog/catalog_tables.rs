//! The catalog tables. Each CHECK mirrors the type the record was parsed into.
use rusqlite::Transaction;

use crate::kernel::anilist_enums::{
    MediaFormat, MediaRelationType, MediaReleaseStatus, MediaSeason, MediaSource, MediaType, TrailerSite,
};
use crate::kernel::storage::{
    count, integer_between, media_id_column, one_of, percent, required, strict_table, text, timestamp,
};

/// The key of a table that holds one row.
pub(super) const SINGLE_ROW_ID: u32 = 1;

pub const MEDIA_ENTRY_TABLE: &str = "media_entry";
pub const MEDIA_GENRE_TABLE: &str = "media_genre";
pub const MEDIA_TAG_TABLE: &str = "media_tag";
pub const MEDIA_STUDIO_TABLE: &str = "media_studio";
pub const MEDIA_RELATION_TABLE: &str = "media_relation";
pub const MEDIA_ENTRY_DETAILS_TABLE: &str = "media_entry_details";
pub(super) const SYNC_MARK_TABLE: &str = "catalog_sync_mark";
pub(super) const TAG_COLLECTION_TABLE: &str = "tag_collection";

fn flag(column: &str) -> String {
    integer_between(column, 0, 1)
}

fn https_url(column: &str) -> String {
    format!("{column} TEXT CHECK ({column} GLOB 'https://?*')")
}

fn fuzzy_date(prefix: &str) -> [String; 3] {
    [
        integer_between(&format!("{prefix}_year"), 1, u16::MAX.into()),
        integer_between(&format!("{prefix}_month"), 1, 12),
        integer_between(&format!("{prefix}_day"), 1, 31),
    ]
}

/// The key of a table holding at most one row per media.
fn media_key() -> String {
    format!("{} PRIMARY KEY", media_id_column("media_id"))
}

fn single_row_key() -> String {
    format!(
        "{} PRIMARY KEY",
        integer_between("row_id", SINGLE_ROW_ID, SINGLE_ROW_ID)
    )
}

fn tag_collection_table() -> String {
    strict_table(
        TAG_COLLECTION_TABLE,
        &[
            single_row_key(),
            timestamp("fetched_at"),
            "descriptions TEXT NOT NULL CHECK (json_type(descriptions) = 'object')".to_owned(),
        ],
    )
}

fn media_reference() -> &'static str {
    "REFERENCES media_entry (media_id) ON DELETE CASCADE"
}

/// One list field of a media entry. The position keeps the order the record had.
fn media_list_table(table: &str, item_columns: &[String]) -> String {
    let mut definitions = vec![
        format!("{} {}", required(media_id_column("media_id")), media_reference()),
        required(count("position")),
    ];
    definitions.extend_from_slice(item_columns);
    definitions.push("PRIMARY KEY (media_id, position)".to_owned());
    strict_table(table, &definitions)
}

fn media_entry_table() -> String {
    let mut definitions = vec![
        media_key(),
        timestamp("updated_at"),
        text("title_romaji"),
        text("title_english"),
        text("title_native"),
        required(one_of("media_type", MediaType::WIRE_NAMES)),
        one_of("format", MediaFormat::WIRE_NAMES),
        one_of("release_status", MediaReleaseStatus::WIRE_NAMES),
        one_of("source", MediaSource::WIRE_NAMES),
        percent("weighted_score"),
        required(count("popularity")),
        required(count("favourites")),
        required(count("trending")),
        media_id_column("id_mal"),
        flag("is_licensed"),
        "country_of_origin TEXT CHECK (country_of_origin GLOB '[A-Z][A-Z]')".to_owned(),
        one_of("season", MediaSeason::WIRE_NAMES),
        integer_between("season_year", 1, u16::MAX.into()),
        count("episodes"),
        count("previous_aired_episode"),
        count("chapters"),
        count("volumes"),
        required(https_url("cover_image")),
    ];
    definitions.extend(fuzzy_date("start"));
    definitions.extend(fuzzy_date("end"));
    strict_table(MEDIA_ENTRY_TABLE, &definitions)
}

fn media_entry_details_table() -> String {
    strict_table(
        MEDIA_ENTRY_DETAILS_TABLE,
        &[
            format!("{} {}", media_key(), media_reference()),
            text("description"),
            https_url("banner_image"),
            text("trailer_id"),
            one_of("trailer_site", TrailerSite::WIRE_NAMES),
            https_url("trailer_thumbnail"),
            integer_between("duration", 1, u32::MAX),
            "CHECK ((trailer_id IS NULL) = (trailer_site IS NULL))".to_owned(),
            "CHECK (trailer_thumbnail IS NULL OR trailer_id IS NOT NULL)".to_owned(),
        ],
    )
}

/// # Errors
/// `SQLite` refuses a statement, for instance because a table already exists.
pub fn create_catalog_tables(transaction: &Transaction<'_>) -> rusqlite::Result<()> {
    let tables = [
        tag_collection_table(),
        media_entry_table(),
        media_list_table(MEDIA_GENRE_TABLE, &[required(text("genre"))]),
        media_list_table(
            MEDIA_TAG_TABLE,
            &[
                required(text("name")),
                required(percent("rank")),
                required(text("category")),
            ],
        ),
        media_list_table(
            MEDIA_STUDIO_TABLE,
            &[
                required(text("name")),
                required(flag("is_main")),
                required(flag("is_animation_studio")),
            ],
        ),
        media_list_table(
            MEDIA_RELATION_TABLE,
            &[
                required(one_of("relation_type", MediaRelationType::WIRE_NAMES)),
                required(media_id_column("related_media_id")),
            ],
        ),
        media_entry_details_table(),
        strict_table(SYNC_MARK_TABLE, &[single_row_key(), timestamp("latest_updated_at")]),
    ];
    transaction.execute_batch(&tables.concat())
}
