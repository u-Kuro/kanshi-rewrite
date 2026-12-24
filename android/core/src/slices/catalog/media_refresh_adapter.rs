//! The fields of a stored entry that change after the catalog build (D72 rule 4; the web
//! `media_refresh_adapter.ts`).
use serde_json::Value;

use super::media_entry::MediaId;
use super::media_object_adapter_constants::WHOLE_MEDIA_OBJECT_FIELD;
use super::media_page_adapter::PAGE_FIELD;
use super::media_raw_reading::{read_enum, read_field};
use crate::kernel::anilist_enums::MediaReleaseStatus;
use crate::kernel::contracts::PercentScore;

/// A query variant may not ask for the last aired episode; the stored one then stays.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AnsweredEpisode {
    NotAsked,
    Answered(Option<u32>),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaRefreshPatch {
    pub media_id: MediaId,
    pub release_status: Option<MediaReleaseStatus>,
    pub episodes: Option<u32>,
    pub previous_aired_episode: AnsweredEpisode,
    pub chapters: Option<u32>,
    pub volumes: Option<u32>,
    pub weighted_score: Option<PercentScore>,
    pub popularity: u32,
}

#[derive(Debug)]
pub struct RefreshedMedia<'answer> {
    pub patch: MediaRefreshPatch,
    /// As answered: JSON null when the media is not on the list, `None` when not asked for.
    pub raw_list_entry: Option<&'answer Value>,
}

/// A media without a readable id or popularity is left as stored.
fn read_refreshed_media(raw_media: &Value) -> Option<RefreshedMedia<'_>> {
    let root = Some(raw_media);
    let previous_aired_episode = raw_media
        .get("previousAiringEpisode")
        .map_or(AnsweredEpisode::NotAsked, |raw_episode| {
            AnsweredEpisode::Answered(read_field(Some(raw_episode), "episode"))
        });
    let patch = MediaRefreshPatch {
        media_id: read_field(root, "id")?,
        release_status: read_enum(raw_media, "status", MediaReleaseStatus::Unrecognized, &mut Vec::new()),
        episodes: read_field(root, "episodes"),
        previous_aired_episode,
        chapters: read_field(root, "chapters"),
        volumes: read_field(root, "volumes"),
        weighted_score: read_field(root, "weightedScore"),
        popularity: read_field(root, "popularity")?,
    };
    Some(RefreshedMedia {
        patch,
        raw_list_entry: raw_media.get("mediaListEntry"),
    })
}

/// `None` when the answer is not a page of media objects.
#[must_use]
pub fn read_media_refresh_page(answered_data: &Value) -> Option<Vec<RefreshedMedia<'_>>> {
    let raw_entries = answered_data
        .get(PAGE_FIELD)?
        .get(WHOLE_MEDIA_OBJECT_FIELD)?
        .as_array()?;
    raw_entries
        .iter()
        .all(Value::is_object)
        .then(|| raw_entries.iter().filter_map(read_refreshed_media).collect())
}
