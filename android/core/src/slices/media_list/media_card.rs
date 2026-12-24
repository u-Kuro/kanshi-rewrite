//! What one card of the lists screen shows, as `media_card_model.ts` reads it for the web.
use rusqlite::{Connection, OptionalExtension};

use crate::kernel::anilist_enums::MediaType;
use crate::slices::catalog::{MEDIA_ENTRY_TABLE, MediaId};
use crate::slices::categories::CategoryRecord;

#[derive(Debug, PartialEq, Eq)]
pub struct MediaCard {
    pub media_id: MediaId,
    /// The English title, else romaji, else native.
    pub shown_title: Option<String>,
    pub cover_image_url: String,
    pub media_type: MediaType,
    pub weighted_score: Option<u8>,
    pub is_hidden_in_category: bool,
}

/// The cards of the given media, in their order. An id the catalog does not have gives no card.
///
/// # Errors
/// The store fails.
pub fn read_media_cards(
    connection: &Connection,
    category: &CategoryRecord,
    media_ids: &[MediaId],
) -> rusqlite::Result<Vec<MediaCard>> {
    let mut statement = connection.prepare(&format!(
        "SELECT coalesce(title_english, title_romaji, title_native), cover_image, media_type, weighted_score
            FROM {MEDIA_ENTRY_TABLE} WHERE media_id = ?1"
    ))?;
    let mut cards = Vec::with_capacity(media_ids.len());
    for &media_id in media_ids {
        let card = statement
            .query_row([media_id.get()], |row| {
                Ok(MediaCard {
                    media_id,
                    shown_title: row.get(0)?,
                    cover_image_url: row.get(1)?,
                    media_type: row.get(2)?,
                    weighted_score: row.get(3)?,
                    is_hidden_in_category: category.hidden_media_ids.contains(&media_id),
                })
            })
            .optional()?;
        cards.extend(card);
    }
    Ok(cards)
}
