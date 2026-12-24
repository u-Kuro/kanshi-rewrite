//! The media the recommender tests are built from.
use std::num::{NonZeroU16, NonZeroU32};

use super::feature_media::{FeatureMedia, FeatureStudio, FeatureTag};
use super::feature_row::{FeatureRow, build_feature_row};
use crate::kernel::anilist_enums::{
    MediaFormat, MediaRelationType, MediaReleaseStatus, MediaSeason, MediaSource, MediaType,
};
use crate::kernel::contracts::{CountryCode, NonEmptyText, PercentScore};
use crate::slices::catalog::{FuzzyDate, MediaId};

pub(super) fn text(value: &str) -> NonEmptyText {
    NonEmptyText::try_from(value.to_owned()).unwrap()
}

pub(super) fn percent(value: u8) -> PercentScore {
    PercentScore::try_from(value).unwrap()
}

pub(super) fn tag(name: &str, rank: u8) -> FeatureTag {
    FeatureTag {
        name: text(name),
        rank: percent(rank),
    }
}

pub(super) fn studio(name: &str, is_main: bool) -> FeatureStudio {
    FeatureStudio {
        name: text(name),
        is_main,
    }
}

/// For rows whose season year the test does not look at.
pub(super) const DECIMAL_SEASON_YEAR: f64 = 2005.5;

pub(super) fn row_of(media: &FeatureMedia) -> FeatureRow<'_> {
    build_feature_row(media, DECIMAL_SEASON_YEAR)
}

pub(super) fn base_media() -> FeatureMedia {
    FeatureMedia {
        media_id: MediaId::new(7391).unwrap(),
        media_type: MediaType::Anime,
        format: Some(MediaFormat::Tv),
        season: Some(MediaSeason::Fall),
        country: Some(CountryCode::try_from("JP".to_owned()).unwrap()),
        release_status: Some(MediaReleaseStatus::Finished),
        source: Some(MediaSource::LightNovel),
        weighted_score: Some(percent(80)),
        popularity: Some(4321),
        favourites: Some(5039),
        episodes: Some(26),
        chapters: None,
        volumes: None,
        duration: NonZeroU32::new(3217),
        start_date: FuzzyDate {
            year: NonZeroU16::new(2005),
            month: None,
            day: None,
        },
        season_year: NonZeroU16::new(2005),
        genres: vec![text("Action"), text("Drama")],
        tags: vec![tag("Mecha", 90), tag("Space", 47)],
        studios: vec![studio("Studio A", true), studio("Studio B", false)],
        relation_types: vec![
            MediaRelationType::Sequel,
            MediaRelationType::Sequel,
            MediaRelationType::SideStory,
        ],
    }
}
