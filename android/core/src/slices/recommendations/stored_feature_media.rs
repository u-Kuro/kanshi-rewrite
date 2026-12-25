//! The stored catalog as the model reads it, as `to_feature_media` of the web's `recommendation_request.ts`.
use rusqlite::{Connection, Row};

use super::feature_media::{FeatureMedia, FeatureStudio, FeatureTag};
use super::training_rows::RelationEdge;
use crate::kernel::anilist_enums::MediaType;
use crate::slices::catalog::{
    FuzzyDate, MEDIA_ENTRY_DETAILS_TABLE, MEDIA_ENTRY_TABLE, MEDIA_GENRE_TABLE, MEDIA_RELATION_TABLE,
    MEDIA_STUDIO_TABLE, MEDIA_TAG_TABLE,
};

/// Every title of a known media type in media id order; `relation_edges` holds the links of the title at the same
/// position.
pub(super) struct StoredFeatureMedia {
    pub(super) media: Vec<FeatureMedia>,
    pub(super) relation_edges: Vec<Vec<RelationEdge>>,
}

fn entry_of(row: &Row<'_>) -> rusqlite::Result<FeatureMedia> {
    Ok(FeatureMedia {
        media_id: row.get("media_id")?,
        media_type: row.get("media_type")?,
        format: row.get("format")?,
        season: row.get("season")?,
        country: row.get("country_of_origin")?,
        release_status: row.get("release_status")?,
        source: row.get("source")?,
        weighted_score: row.get("weighted_score")?,
        popularity: row.get("popularity")?,
        favourites: row.get("favourites")?,
        episodes: row.get("episodes")?,
        chapters: row.get("chapters")?,
        volumes: row.get("volumes")?,
        duration: row.get("duration")?,
        start_date: FuzzyDate {
            year: row.get("start_year")?,
            month: row.get("start_month")?,
            day: row.get("start_day")?,
        },
        season_year: row.get("season_year")?,
        genres: Vec::new(),
        tags: Vec::new(),
        studios: Vec::new(),
        relation_types: Vec::new(),
    })
}

fn read_entries(connection: &Connection) -> rusqlite::Result<Vec<FeatureMedia>> {
    let mut entries: Vec<FeatureMedia> = connection
        .prepare(&format!(
            "SELECT * FROM {MEDIA_ENTRY_TABLE}
                LEFT JOIN (SELECT media_id, duration FROM {MEDIA_ENTRY_DETAILS_TABLE}) USING (media_id)
                ORDER BY media_id"
        ))?
        .query_map([], entry_of)?
        .collect::<rusqlite::Result<_>>()?;
    entries.retain(|media| media.media_type != MediaType::Unrecognized);
    Ok(entries)
}

/// Hands each row of one list table to `add`, with the position of its title; a row of a left out title is skipped.
fn read_list_rows(
    connection: &Connection,
    table: &str,
    media: &mut [FeatureMedia],
    mut add: impl FnMut(&mut FeatureMedia, usize, &Row<'_>) -> rusqlite::Result<()>,
) -> rusqlite::Result<()> {
    let mut statement = connection.prepare(&format!("SELECT * FROM {table} ORDER BY media_id, position"))?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        let media_id = row.get("media_id")?;
        if let Ok(position) = media.binary_search_by_key(&media_id, |title| title.media_id) {
            add(&mut media[position], position, row)?;
        }
    }
    Ok(())
}

/// One read transaction, so the five tables agree with each other.
pub(super) fn read_stored_feature_media(connection: &mut Connection) -> rusqlite::Result<StoredFeatureMedia> {
    let transaction = connection.transaction()?;
    let mut media = read_entries(&transaction)?;
    let mut relation_edges = vec![Vec::new(); media.len()];
    read_list_rows(&transaction, MEDIA_GENRE_TABLE, &mut media, |title, _, row| {
        title.genres.push(row.get("genre")?);
        Ok(())
    })?;
    read_list_rows(&transaction, MEDIA_TAG_TABLE, &mut media, |title, _, row| {
        title.tags.push(FeatureTag {
            name: row.get("name")?,
            rank: row.get("rank")?,
        });
        Ok(())
    })?;
    read_list_rows(&transaction, MEDIA_STUDIO_TABLE, &mut media, |title, _, row| {
        title.studios.push(FeatureStudio {
            name: row.get("name")?,
            is_main: row.get("is_main")?,
        });
        Ok(())
    })?;
    read_list_rows(
        &transaction,
        MEDIA_RELATION_TABLE,
        &mut media,
        |title, position, row| {
            let relation_type = row.get("relation_type")?;
            title.relation_types.push(relation_type);
            relation_edges[position].push(RelationEdge {
                relation_type,
                related_media_id: row.get("related_media_id")?,
            });
            Ok(())
        },
    )?;
    Ok(StoredFeatureMedia { media, relation_edges })
}
