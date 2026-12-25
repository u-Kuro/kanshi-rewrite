//! What the details view shows of one entry, as `media_details_model.ts` reads it for the web.
use rusqlite::types::FromSql;
use rusqlite::{Connection, OptionalExtension};

use crate::kernel::anilist_enums::{MediaFormat, MediaReleaseStatus, MediaSeason, MediaType, TrailerSite};
use crate::slices::catalog::{
    MEDIA_ENTRY_DETAILS_TABLE, MEDIA_ENTRY_TABLE, MEDIA_GENRE_TABLE, MEDIA_STUDIO_TABLE, MEDIA_TAG_TABLE, MediaId,
};
use crate::slices::categories::CategoryRecord;
use crate::slices::trailers::{TrailerSearchTitles, trailer_search_url, trailer_watch_url};

use super::media_card::{MediaCard, read_media_cards};

const ANILIST_SITE_URL: &str = "https://anilist.co";

#[derive(Debug, PartialEq, Eq)]
pub struct MediaDetailsTag {
    pub name: String,
    pub rank: u8,
}

#[derive(Debug, PartialEq, Eq)]
pub struct MediaDetails {
    pub card: MediaCard,
    pub popularity: u32,
    pub format: Option<MediaFormat>,
    pub country_of_origin: Option<String>,
    pub season: Option<MediaSeason>,
    /// The season year, else the year it started, else the year it ended.
    pub shown_year: Option<u16>,
    pub release_status: Option<MediaReleaseStatus>,
    /// Each name once, in the order of the entry.
    pub studio_names: Vec<String>,
    pub genre_names: Vec<String>,
    pub tags: Vec<MediaDetailsTag>,
    pub volumes: Option<u32>,
    pub duration_minutes: Option<u32>,
    pub description: Option<String>,
    /// The banner, else the thumbnail of the trailer.
    pub banner_url: Option<String>,
    /// None for a type `AniList` added later.
    pub anilist_page_url: Option<String>,
    /// The trailer when it is on `YouTube`, else the keyword search; none without a title.
    pub youtube_url: Option<String>,
}

fn anilist_page_url(media_type: MediaType, media_id: MediaId) -> Option<String> {
    let path = match media_type {
        MediaType::Anime => "anime",
        MediaType::Manga => "manga",
        MediaType::Unrecognized => return None,
    };
    Some(format!("{ANILIST_SITE_URL}/{path}/{media_id}"))
}

fn read_names<Name: FromSql>(
    connection: &Connection,
    table: &str,
    column: &str,
    media_id: MediaId,
) -> rusqlite::Result<Vec<Name>> {
    connection
        .prepare(&format!(
            "SELECT {column} FROM {table} WHERE media_id = ?1 ORDER BY position"
        ))?
        .query_map([media_id], |row| row.get(0))?
        .collect()
}

fn read_tags(connection: &Connection, media_id: MediaId) -> rusqlite::Result<Vec<MediaDetailsTag>> {
    connection
        .prepare(&format!(
            "SELECT name, rank FROM {MEDIA_TAG_TABLE} WHERE media_id = ?1 ORDER BY position"
        ))?
        .query_map([media_id], |row| {
            Ok(MediaDetailsTag {
                name: row.get(0)?,
                rank: row.get(1)?,
            })
        })?
        .collect()
}

/// None when the catalog does not have the media.
///
/// # Errors
/// The store fails.
pub fn read_media_details(
    connection: &Connection,
    category: &CategoryRecord,
    media_id: MediaId,
) -> rusqlite::Result<Option<MediaDetails>> {
    let Some(card) = read_media_cards(connection, category, &[media_id])?.pop() else {
        return Ok(None);
    };
    let mut studio_names: Vec<String> = Vec::new();
    for name in read_names::<String>(connection, MEDIA_STUDIO_TABLE, "name", media_id)? {
        if !studio_names.contains(&name) {
            studio_names.push(name);
        }
    }
    let genre_names = read_names(connection, MEDIA_GENRE_TABLE, "genre", media_id)?;
    let tags = read_tags(connection, media_id)?;
    let media_type = card.media_type;
    connection
        .query_row(
            &format!(
                "SELECT popularity, format, country_of_origin, season, coalesce(season_year, start_year, end_year),
                    release_status, volumes, title_english, title_romaji, title_native, duration, description,
                    coalesce(banner_image, trailer_thumbnail), trailer_id, trailer_site
                    FROM {MEDIA_ENTRY_TABLE} LEFT JOIN {MEDIA_ENTRY_DETAILS_TABLE} USING (media_id)
                    WHERE media_id = ?1"
            ),
            [media_id],
            |row| {
                let format: Option<MediaFormat> = row.get("format")?;
                let trailer_id: Option<String> = row.get("trailer_id")?;
                let trailer_site: Option<TrailerSite> = row.get("trailer_site")?;
                let youtube_url = if let (Some(trailer_id), Some(TrailerSite::Youtube)) = (&trailer_id, trailer_site) {
                    Some(trailer_watch_url(trailer_id))
                } else {
                    let english: Option<String> = row.get("title_english")?;
                    let romaji: Option<String> = row.get("title_romaji")?;
                    let native: Option<String> = row.get("title_native")?;
                    let titles = TrailerSearchTitles {
                        english: english.as_deref(),
                        romaji: romaji.as_deref(),
                        native: native.as_deref(),
                    };
                    trailer_search_url(titles, format)
                };
                Ok(MediaDetails {
                    card,
                    popularity: row.get("popularity")?,
                    format,
                    country_of_origin: row.get("country_of_origin")?,
                    season: row.get("season")?,
                    shown_year: row.get(4)?,
                    release_status: row.get("release_status")?,
                    studio_names,
                    genre_names,
                    tags,
                    volumes: row.get("volumes")?,
                    duration_minutes: row.get("duration")?,
                    description: row.get("description")?,
                    banner_url: row.get(12)?,
                    anilist_page_url: anilist_page_url(media_type, media_id),
                    youtube_url,
                })
            },
        )
        .optional()
}
