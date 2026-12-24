//! One media object of an `AniList` answer as the two stored records (same rules as the web adapter).
//! A bad field falls back; only a media without id, change time, type or cover is skipped.
use serde_json::Value;

use super::media_entry::{FuzzyDate, MediaEntry, MediaEntryDetails, MediaId, MediaTitle, MediaTrailer};
use super::media_object_adapter_constants::{
    COVER_IMAGE_FIELD, COVER_LARGE_FIELD, FORMAT_FIELD, ID_FIELD, RELEASE_STATUS_FIELD, SEASON_FIELD, SOURCE_FIELD,
    TITLE_FIELD, TRAILER_FIELD, TYPE_FIELD, UPDATED_AT_FIELD, WHOLE_MEDIA_OBJECT_FIELD,
};
use super::media_object_lists::{read_genres, read_relations, read_studios, read_tags};
use super::media_raw_reading::{UnrecognizedValue, read_enum, read_field};
use crate::kernel::anilist_enums::{MediaFormat, MediaReleaseStatus, MediaSeason, MediaSource, MediaType};
use crate::kernel::contracts::HttpsUrl;

#[derive(Debug)]
pub struct AdaptedMedia {
    pub entry: MediaEntry,
    pub details: MediaEntryDetails,
    pub unrecognized_values: Vec<UnrecognizedValue>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SkippedMedia {
    pub failed_field_name: &'static str,
    pub media_id: Option<MediaId>,
}

/// The fields a media cannot be stored without.
struct RequiredFields {
    media_id: MediaId,
    updated_at: u64,
    media_type: MediaType,
    cover_image: HttpsUrl,
}

fn read_required_fields(
    raw_media: &Value,
    unrecognized_values: &mut Vec<UnrecognizedValue>,
) -> Result<RequiredFields, SkippedMedia> {
    let skipped = |failed_field_name, media_id| SkippedMedia {
        failed_field_name,
        media_id,
    };
    if !raw_media.is_object() {
        return Err(skipped(WHOLE_MEDIA_OBJECT_FIELD, None));
    }
    let media_id = read_field(Some(raw_media), ID_FIELD).ok_or_else(|| skipped(ID_FIELD, None))?;
    let missing = |field_name| skipped(field_name, Some(media_id));
    Ok(RequiredFields {
        media_id,
        updated_at: read_field(Some(raw_media), UPDATED_AT_FIELD).ok_or_else(|| missing(UPDATED_AT_FIELD))?,
        media_type: read_enum(raw_media, TYPE_FIELD, MediaType::Unrecognized, unrecognized_values)
            .ok_or_else(|| missing(TYPE_FIELD))?,
        cover_image: read_field(raw_media.get(COVER_IMAGE_FIELD), COVER_LARGE_FIELD)
            .ok_or_else(|| missing(COVER_IMAGE_FIELD))?,
    })
}

fn read_title(raw_title: Option<&Value>) -> MediaTitle {
    MediaTitle {
        romaji: read_field(raw_title, "romaji"),
        english: read_field(raw_title, "english"),
        native: read_field(raw_title, "native"),
    }
}

fn read_fuzzy_date(raw_date: Option<&Value>) -> FuzzyDate {
    FuzzyDate {
        year: read_field(raw_date, "year"),
        month: read_field(raw_date, "month"),
        day: read_field(raw_date, "day"),
    }
}

fn read_trailer(raw_trailer: Option<&Value>) -> Option<MediaTrailer> {
    Some(MediaTrailer {
        trailer_id: read_field(raw_trailer, ID_FIELD)?,
        site: read_field(raw_trailer, "site")?,
        thumbnail: read_field(raw_trailer, "thumbnail"),
    })
}

fn read_entry(
    raw_media: &Value,
    required: RequiredFields,
    unrecognized_values: &mut Vec<UnrecognizedValue>,
) -> MediaEntry {
    let root = Some(raw_media);
    // The order of these reads is the order of the reported values.
    let format = read_enum(raw_media, FORMAT_FIELD, MediaFormat::Unrecognized, unrecognized_values);
    let release_status = read_enum(
        raw_media,
        RELEASE_STATUS_FIELD,
        MediaReleaseStatus::Unrecognized,
        unrecognized_values,
    );
    let source = read_enum(raw_media, SOURCE_FIELD, MediaSource::Unrecognized, unrecognized_values);
    let season = read_enum(raw_media, SEASON_FIELD, MediaSeason::Unrecognized, unrecognized_values);
    MediaEntry {
        media_id: required.media_id,
        updated_at: required.updated_at,
        title: read_title(raw_media.get(TITLE_FIELD)),
        media_type: required.media_type,
        format,
        release_status,
        source,
        weighted_score: read_field(root, "weightedScore"),
        popularity: read_field(root, "popularity").unwrap_or_default(),
        favourites: read_field(root, "favourites").unwrap_or_default(),
        trending: read_field(root, "trending").unwrap_or_default(),
        id_mal: read_field(root, "idMal"),
        is_licensed: read_field(root, "isLicensed"),
        country_of_origin: read_field(root, "countryOfOrigin"),
        start_date: read_fuzzy_date(raw_media.get("startDate")),
        end_date: read_fuzzy_date(raw_media.get("endDate")),
        season,
        season_year: read_field(root, "seasonYear"),
        episodes: read_field(root, "episodes"),
        previous_aired_episode: read_field(raw_media.get("previousAiringEpisode"), "episode"),
        chapters: read_field(root, "chapters"),
        volumes: read_field(root, "volumes"),
        genres: read_genres(raw_media.get("genres")),
        tags: read_tags(raw_media.get("tags")),
        studios: read_studios(raw_media.get("studios")),
        relations: read_relations(raw_media.get("relations"), unrecognized_values),
        cover_image: required.cover_image,
    }
}

/// # Errors
/// Names the first required field the media lacks.
pub fn adapt_media_object(raw_media: &Value) -> Result<AdaptedMedia, SkippedMedia> {
    let mut unrecognized_values = Vec::new();
    let required = read_required_fields(raw_media, &mut unrecognized_values)?;
    let details = MediaEntryDetails {
        media_id: required.media_id,
        description: read_field(Some(raw_media), "description"),
        banner_image: read_field(Some(raw_media), "bannerImage"),
        trailer: read_trailer(raw_media.get(TRAILER_FIELD)),
        duration: read_field(Some(raw_media), "duration"),
    };
    Ok(AdaptedMedia {
        entry: read_entry(raw_media, required, &mut unrecognized_values),
        details,
        unrecognized_values,
    })
}
