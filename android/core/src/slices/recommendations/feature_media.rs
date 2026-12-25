//! What the feature row needs of one title, as `feature_media.ts`. An adapter turns a catalog entry into this.
use std::num::{NonZeroU16, NonZeroU32};

use crate::kernel::anilist_enums::{
    MediaFormat, MediaRelationType, MediaReleaseStatus, MediaSeason, MediaSource, MediaType,
};
use crate::kernel::contracts::{CountryCode, NonEmptyText, PercentScore};
use crate::slices::catalog::{FuzzyDate, MediaId};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeatureTag {
    pub name: NonEmptyText,
    pub rank: PercentScore,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeatureStudio {
    pub name: NonEmptyText,
    pub is_main: bool,
}

#[derive(Debug, Clone)]
pub struct FeatureMedia {
    pub media_id: MediaId,
    pub media_type: MediaType,
    pub format: Option<MediaFormat>,
    pub season: Option<MediaSeason>,
    pub country: Option<CountryCode>,
    pub release_status: Option<MediaReleaseStatus>,
    pub source: Option<MediaSource>,
    pub weighted_score: Option<PercentScore>,
    pub popularity: Option<u32>,
    pub favourites: Option<u32>,
    pub episodes: Option<u32>,
    pub chapters: Option<u32>,
    pub volumes: Option<u32>,
    pub duration: Option<NonZeroU32>,
    pub start_date: FuzzyDate,
    pub season_year: Option<NonZeroU16>,
    pub genres: Vec<NonEmptyText>,
    pub tags: Vec<FeatureTag>,
    pub studios: Vec<FeatureStudio>,
    /// One per relation edge.
    pub relation_types: Vec<MediaRelationType>,
}
