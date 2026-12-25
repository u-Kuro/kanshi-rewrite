//! The read of the details view.
use kanshi_core::kernel::anilist_enums::{MediaFormat, MediaReleaseStatus, MediaSeason};
use kanshi_core::slices::media_list::{MediaDetails, read_media_details};

use crate::category_exports::{find_category, parse_category_id, parse_media_id};
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;
use crate::media_list_exports::MediaCardItem;

/// A core enum as the app sees it. A value this release does not know has no kind.
macro_rules! shown_kind {
    ($name:ident of $core_name:ident { $($variant:ident),+ }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
        pub enum $name {
            $($variant),+
        }

        impl $name {
            fn known(value: $core_name) -> Option<Self> {
                match value {
                    $($core_name::$variant => Some(Self::$variant),)+
                    $core_name::Unrecognized => None,
                }
            }
        }
    };
}

shown_kind!(MediaFormatKind of MediaFormat { Tv, TvShort, Movie, Special, Ova, Ona, Music, Manga, Novel, OneShot });
shown_kind!(SeasonKind of MediaSeason { Winter, Spring, Summer, Fall });
shown_kind!(ReleaseStatusKind of MediaReleaseStatus { Finished, Releasing, NotYetReleased, Cancelled, Hiatus });

#[derive(Debug, PartialEq, Eq, uniffi::Record)]
pub struct MediaDetailsTagItem {
    pub name: String,
    pub rank: u8,
}

#[derive(Debug, PartialEq, Eq, uniffi::Record)]
pub struct MediaDetailsItem {
    pub card: MediaCardItem,
    pub popularity: u32,
    pub format: Option<MediaFormatKind>,
    pub country_of_origin: Option<String>,
    pub season: Option<SeasonKind>,
    pub shown_year: Option<u16>,
    pub release_status: Option<ReleaseStatusKind>,
    pub studio_names: Vec<String>,
    pub genre_names: Vec<String>,
    pub tags: Vec<MediaDetailsTagItem>,
    pub volumes: Option<u32>,
    pub duration_minutes: Option<u32>,
    pub description: Option<String>,
    pub banner_url: Option<String>,
    pub anilist_page_url: Option<String>,
    pub youtube_url: Option<String>,
}

impl From<MediaDetails> for MediaDetailsItem {
    fn from(details: MediaDetails) -> Self {
        Self {
            card: MediaCardItem::from(details.card),
            popularity: details.popularity,
            format: details.format.and_then(MediaFormatKind::known),
            country_of_origin: details.country_of_origin,
            season: details.season.and_then(SeasonKind::known),
            shown_year: details.shown_year,
            release_status: details.release_status.and_then(ReleaseStatusKind::known),
            studio_names: details.studio_names,
            genre_names: details.genre_names,
            tags: details
                .tags
                .into_iter()
                .map(|tag| MediaDetailsTagItem {
                    name: tag.name,
                    rank: tag.rank,
                })
                .collect(),
            volumes: details.volumes,
            duration_minutes: details.duration_minutes,
            description: details.description,
            banner_url: details.banner_url,
            anilist_page_url: details.anilist_page_url,
            youtube_url: details.youtube_url,
        }
    }
}

#[uniffi::export]
impl KanshiCore {
    /// What the details view shows of one entry opened from a category; none when the catalog does not have it.
    ///
    /// # Errors
    /// An empty or unknown category id, a zero media id, or the store fails.
    pub fn read_media_details(
        &self,
        category_id: String,
        media_id: u32,
    ) -> Result<Option<MediaDetailsItem>, FacadeError> {
        let category_id = parse_category_id(category_id)?;
        let media_id = parse_media_id(media_id)?;
        let mut connection = self.locked_connection();
        let category = find_category(&mut connection, &category_id)?;
        Ok(read_media_details(&connection, &category, media_id)?.map(MediaDetailsItem::from))
    }
}
