//! The media list calls of the lists screen.
use std::num::NonZeroU16;

use kanshi_core::kernel::anilist_enums::MediaType;
use kanshi_core::kernel::contracts::BoundedNumber;
use kanshi_core::slices::airing::read_airing_rows;
use kanshi_core::slices::custom_dislikes::read_custom_dislikes;
use kanshi_core::slices::media_list::{
    MediaCard, MediaFilterContext, RelationAiringRow, count_list_pages, read_media_cards, reference_season_index,
    select_category_page,
};

use crate::category_exports::{find_category, parse_category_id};
use crate::core_facade::KanshiCore;
use crate::facade_error::{FacadeError, invalid_argument};

/// The phone's clock in its own time zone, which decides the current season and what has aired.
#[derive(Debug, Clone, Copy, uniffi::Record)]
pub struct LocalMoment {
    pub year: u16,
    pub month: u8,
    pub epoch_seconds: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum MediaKind {
    Anime,
    Manga,
}

/// A type this release does not know has no kind, so its card has no type badge.
fn known_media_kind(media_type: MediaType) -> Option<MediaKind> {
    match media_type {
        MediaType::Anime => Some(MediaKind::Anime),
        MediaType::Manga => Some(MediaKind::Manga),
        MediaType::Unrecognized => None,
    }
}

#[derive(Debug, PartialEq, Eq, uniffi::Record)]
pub struct MediaCardItem {
    pub media_id: u32,
    pub shown_title: Option<String>,
    pub cover_image_url: String,
    pub media_kind: Option<MediaKind>,
    pub weighted_score: Option<u8>,
    pub is_hidden_in_category: bool,
}

impl From<MediaCard> for MediaCardItem {
    fn from(card: MediaCard) -> Self {
        Self {
            media_id: card.media_id.get(),
            shown_title: card.shown_title,
            cover_image_url: card.cover_image_url,
            media_kind: known_media_kind(card.media_type),
            weighted_score: card.weighted_score,
            is_hidden_in_category: card.is_hidden_in_category,
        }
    }
}

#[derive(Debug, PartialEq, Eq, uniffi::Record)]
pub struct CategoryPage {
    pub cards: Vec<MediaCardItem>,
    pub listed_count: u32,
    pub page_count: u32,
}

fn season_index_of(moment: LocalMoment) -> Result<u32, FacadeError> {
    let year = NonZeroU16::new(moment.year).ok_or_else(|| invalid_argument("the year is zero"))?;
    let month = BoundedNumber::try_from(moment.month).map_err(|_| invalid_argument("the month is not 1 to 12"))?;
    Ok(reference_season_index(year, month))
}

#[uniffi::export]
impl KanshiCore {
    /// One page of a category, counted from 0; empty past the end. An empty searched text searches nothing.
    ///
    /// # Errors
    /// An empty or unknown category id, an impossible local moment, or the store fails.
    pub fn read_category_page(
        &self,
        category_id: String,
        searched_text: String,
        page_index: u32,
        local_moment: LocalMoment,
    ) -> Result<CategoryPage, FacadeError> {
        let category_id = parse_category_id(category_id)?;
        let season_index = season_index_of(local_moment)?;
        // One guard for every read, so the cards belong to the same stored state as the page.
        let mut connection = self.locked_connection();
        let category = find_category(&mut connection, &category_id)?;
        let custom_dislikes = read_custom_dislikes(&connection)?;
        let airing_rows: Vec<RelationAiringRow> = read_airing_rows(&connection)?
            .into_iter()
            .map(|row| RelationAiringRow {
                media_id: row.record.media_id,
                episode: row.record.episode,
                airing_at_seconds: i64::from(row.record.airing_at_seconds.get()),
            })
            .collect();
        let context = MediaFilterContext::new(season_index, &airing_rows, local_moment.epoch_seconds);
        let page = select_category_page(
            &mut connection,
            &category,
            &custom_dislikes,
            &context,
            &searched_text,
            page_index,
        )?;
        let cards = read_media_cards(&connection, &category, &page.media_ids)?;
        Ok(CategoryPage {
            cards: cards.into_iter().map(MediaCardItem::from).collect(),
            listed_count: page.listed_count,
            page_count: count_list_pages(page.listed_count),
        })
    }
}
