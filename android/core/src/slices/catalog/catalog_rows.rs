//! Turns catalog records into the rows of the catalog tables.
#[cfg(test)]
use rusqlite::Connection;
use rusqlite::{ToSql, Transaction};

use super::catalog_tables::{
    MEDIA_ENTRY_DETAILS_TABLE, MEDIA_ENTRY_TABLE, MEDIA_GENRE_TABLE, MEDIA_RELATION_TABLE, MEDIA_STUDIO_TABLE,
    MEDIA_TAG_TABLE, SINGLE_ROW_ID, SYNC_MARK_TABLE,
};
use super::{MediaEntry, MediaEntryDetails, MediaId};
use crate::kernel::contracts::HttpsUrl;
use crate::kernel::storage::RowInserter;

pub(super) struct CatalogRows<'transaction> {
    entries: RowInserter<'transaction>,
    genres: RowInserter<'transaction>,
    tags: RowInserter<'transaction>,
    studios: RowInserter<'transaction>,
    relations: RowInserter<'transaction>,
    details: RowInserter<'transaction>,
    sync_mark: RowInserter<'transaction>,
}

/// Writes one list field, giving each item its place in the list.
fn insert_list<Item>(
    inserter: &mut RowInserter<'_>,
    media_id: MediaId,
    items: &[Item],
    columns_of: impl for<'item> Fn(&'item Item) -> Vec<(&'static str, &'item dyn ToSql)>,
) -> rusqlite::Result<()> {
    for (position, item) in items.iter().enumerate() {
        let mut row: Vec<(&str, &dyn ToSql)> = vec![("media_id", &media_id)];
        let position =
            u64::try_from(position).map_err(|error| rusqlite::Error::ToSqlConversionFailure(error.into()))?;
        row.push(("position", &position));
        row.extend(columns_of(item));
        inserter.insert(&row)?;
    }
    Ok(())
}

impl<'transaction> CatalogRows<'transaction> {
    pub(super) fn new(transaction: &'transaction Transaction<'transaction>) -> Self {
        let inserter = |table| RowInserter::new(transaction, table);
        Self {
            entries: inserter(MEDIA_ENTRY_TABLE),
            genres: inserter(MEDIA_GENRE_TABLE),
            tags: inserter(MEDIA_TAG_TABLE),
            studios: inserter(MEDIA_STUDIO_TABLE),
            relations: inserter(MEDIA_RELATION_TABLE),
            details: inserter(MEDIA_ENTRY_DETAILS_TABLE),
            sync_mark: inserter(SYNC_MARK_TABLE),
        }
    }

    pub(super) fn insert_entry(&mut self, entry: &MediaEntry) -> rusqlite::Result<()> {
        self.entries.insert(&[
            ("media_id", &entry.media_id),
            ("updated_at", &entry.updated_at),
            ("title_romaji", &entry.title.romaji),
            ("title_english", &entry.title.english),
            ("title_native", &entry.title.native),
            ("media_type", &entry.media_type),
            ("format", &entry.format),
            ("release_status", &entry.release_status),
            ("source", &entry.source),
            ("weighted_score", &entry.weighted_score),
            ("popularity", &entry.popularity),
            ("favourites", &entry.favourites),
            ("trending", &entry.trending),
            ("id_mal", &entry.id_mal),
            ("is_licensed", &entry.is_licensed),
            ("country_of_origin", &entry.country_of_origin),
            ("start_year", &entry.start_date.year),
            ("start_month", &entry.start_date.month),
            ("start_day", &entry.start_date.day),
            ("end_year", &entry.end_date.year),
            ("end_month", &entry.end_date.month),
            ("end_day", &entry.end_date.day),
            ("season", &entry.season),
            ("season_year", &entry.season_year),
            ("episodes", &entry.episodes),
            ("previous_aired_episode", &entry.previous_aired_episode),
            ("chapters", &entry.chapters),
            ("volumes", &entry.volumes),
            ("cover_image", &entry.cover_image),
        ])?;
        let media_id = entry.media_id;
        insert_list(&mut self.genres, media_id, &entry.genres, |genre| {
            vec![("genre", genre)]
        })?;
        insert_list(&mut self.tags, media_id, &entry.tags, |tag| {
            vec![("name", &tag.name), ("rank", &tag.rank), ("category", &tag.category)]
        })?;
        insert_list(&mut self.studios, media_id, &entry.studios, |studio| {
            vec![
                ("name", &studio.name),
                ("is_main", &studio.is_main),
                ("is_animation_studio", &studio.is_animation_studio),
            ]
        })?;
        insert_list(&mut self.relations, media_id, &entry.relations, |relation| {
            vec![
                ("relation_type", &relation.relation_type),
                ("related_media_id", &relation.related_media_id),
            ]
        })
    }

    pub(super) fn insert_details(&mut self, details: &MediaEntryDetails) -> rusqlite::Result<()> {
        let trailer = details.trailer.as_ref();
        self.details.insert(&[
            ("media_id", &details.media_id),
            ("description", &details.description),
            ("banner_image", &details.banner_image),
            ("trailer_id", &trailer.map(|trailer| trailer.trailer_id.as_str())),
            ("trailer_site", &trailer.map(|trailer| trailer.site)),
            (
                "trailer_thumbnail",
                &trailer
                    .and_then(|trailer| trailer.thumbnail.as_ref())
                    .map(HttpsUrl::as_str),
            ),
            ("duration", &details.duration),
        ])
    }

    pub(super) fn insert_sync_mark(&mut self, latest_updated_at: u64) -> rusqlite::Result<()> {
        self.sync_mark
            .insert(&[("row_id", &SINGLE_ROW_ID), ("latest_updated_at", &latest_updated_at)])
    }
}

/// Stores records as the import does, for the tests of the slices that read the catalog.
#[cfg(test)]
pub(crate) fn store_media(connection: &mut Connection, entries: &[MediaEntry], details: &[MediaEntryDetails]) {
    crate::kernel::storage::run_write_transaction(connection, |transaction| {
        let mut rows = CatalogRows::new(transaction);
        entries.iter().try_for_each(|entry| rows.insert_entry(entry))?;
        details.iter().try_for_each(|detail| rows.insert_details(detail))
    })
    .unwrap();
}
