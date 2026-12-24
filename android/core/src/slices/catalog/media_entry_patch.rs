//! Writes the refreshed fields over stored entries (the web `catalog_entry_patch.ts`).
use rusqlite::{Transaction, params};

use super::catalog_tables::MEDIA_ENTRY_TABLE;
use super::media_refresh_adapter::{AnsweredEpisode, MediaRefreshPatch};

/// Call inside a write transaction. A media the catalog does not hold is not created from a patch.
/// `updated_at` stays, so the next catalog update still reads the whole change.
///
/// # Errors
/// The store fails.
pub fn patch_media_entries_in(transaction: &Transaction<'_>, patches: &[MediaRefreshPatch]) -> rusqlite::Result<()> {
    let mut statement = transaction.prepare(&format!(
        "UPDATE {MEDIA_ENTRY_TABLE} SET release_status = ?2, episodes = ?3, chapters = ?4, volumes = ?5,
            weighted_score = ?6, popularity = ?7,
            previous_aired_episode = CASE WHEN ?8 THEN ?9 ELSE previous_aired_episode END
            WHERE media_id = ?1"
    ))?;
    patches.iter().try_for_each(|patch| {
        let (is_episode_answered, previous_aired_episode) = match patch.previous_aired_episode {
            AnsweredEpisode::NotAsked => (false, None),
            AnsweredEpisode::Answered(episode) => (true, episode),
        };
        statement
            .execute(params![
                patch.media_id,
                patch.release_status,
                patch.episodes,
                patch.chapters,
                patch.volumes,
                patch.weighted_score,
                patch.popularity,
                is_episode_answered,
                previous_aired_episode,
            ])
            .map(drop)
    })
}
