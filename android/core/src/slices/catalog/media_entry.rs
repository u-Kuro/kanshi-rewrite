//! The hot and cold fields of one media. A nullable field must still be present.
use std::num::{NonZeroU16, NonZeroU32};

use serde::Deserialize;

use crate::kernel::anilist_enums::{
    MediaFormat, MediaRelationType, MediaReleaseStatus, MediaSeason, MediaSource, MediaType, TrailerSite,
};
use crate::kernel::contracts::{BoundedNumber, CountryCode, HttpsUrl, NonEmptyText, PercentScore};

pub type MediaId = NonZeroU32;
type CalendarMonth = BoundedNumber<1, 12>;
type CalendarDay = BoundedNumber<1, 31>;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaTitle {
    #[serde(deserialize_with = "Option::deserialize")]
    pub romaji: Option<NonEmptyText>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub english: Option<NonEmptyText>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub native: Option<NonEmptyText>,
}

/// A date AniList may know only in part.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FuzzyDate {
    #[serde(deserialize_with = "Option::deserialize")]
    pub year: Option<NonZeroU16>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub month: Option<CalendarMonth>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub day: Option<CalendarDay>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaTag {
    pub name: NonEmptyText,
    pub rank: PercentScore,
    pub category: NonEmptyText,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaStudio {
    pub name: NonEmptyText,
    pub is_main: bool,
    pub is_animation_studio: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaRelation {
    pub relation_type: MediaRelationType,
    pub related_media_id: MediaId,
}

/// The hot fields, read by every filter, sort and ranking.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaEntry {
    pub media_id: MediaId,
    pub updated_at: u64,
    pub title: MediaTitle,
    #[serde(rename = "type")]
    pub media_type: MediaType,
    #[serde(deserialize_with = "Option::deserialize")]
    pub format: Option<MediaFormat>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub release_status: Option<MediaReleaseStatus>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub source: Option<MediaSource>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub weighted_score: Option<PercentScore>,
    pub popularity: u32,
    pub favourites: u32,
    pub trending: u32,
    #[serde(deserialize_with = "Option::deserialize")]
    pub id_mal: Option<NonZeroU32>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub is_licensed: Option<bool>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub country_of_origin: Option<CountryCode>,
    pub start_date: FuzzyDate,
    pub end_date: FuzzyDate,
    #[serde(deserialize_with = "Option::deserialize")]
    pub season: Option<MediaSeason>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub season_year: Option<NonZeroU16>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub episodes: Option<u32>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub previous_aired_episode: Option<u32>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub chapters: Option<u32>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub volumes: Option<u32>,
    pub genres: Vec<NonEmptyText>,
    pub tags: Vec<MediaTag>,
    pub studios: Vec<MediaStudio>,
    pub relations: Vec<MediaRelation>,
    pub cover_image: HttpsUrl,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaTrailer {
    pub trailer_id: NonEmptyText,
    pub site: TrailerSite,
    #[serde(deserialize_with = "Option::deserialize")]
    pub thumbnail: Option<HttpsUrl>,
}

/// The cold fields, read only when a media is opened.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaEntryDetails {
    pub media_id: MediaId,
    #[serde(deserialize_with = "Option::deserialize")]
    pub description: Option<NonEmptyText>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub banner_image: Option<HttpsUrl>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub trailer: Option<MediaTrailer>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub duration: Option<NonZeroU32>,
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::test_support::contract_fixture;

    fn shared_record() -> Value {
        serde_json::from_str(contract_fixture!("media_entry_record.json")).unwrap()
    }

    fn is_accepted(record: Value) -> bool {
        serde_json::from_value::<MediaEntry>(record).is_ok()
    }

    #[test]
    fn reads_the_shared_record() {
        let entry: MediaEntry = serde_json::from_value(shared_record()).unwrap();
        assert_eq!(entry.media_type, MediaType::Anime);
        assert_eq!(entry.weighted_score.map(BoundedNumber::get), Some(90));
    }

    #[test]
    fn refuses_what_the_web_refuses() {
        for (field, value) in [
            ("site_url", json!("x")),
            ("weighted_score", json!(101)),
            ("type", json!("BOOK")),
        ] {
            let mut record = shared_record();
            record[field] = value;
            assert!(!is_accepted(record), "{field}");
        }
        let mut record = shared_record();
        record.as_object_mut().unwrap().remove("season");
        assert!(!is_accepted(record));
    }

    #[test]
    fn reads_details() {
        let details: MediaEntryDetails = serde_json::from_value(json!({
            "media_id": 1, "description": null, "banner_image": null, "duration": 27,
            "trailer": { "trailer_id": "abc", "site": "youtube", "thumbnail": null },
        }))
        .unwrap();
        assert_eq!(details.duration.map(NonZeroU32::get), Some(27));
    }
}
