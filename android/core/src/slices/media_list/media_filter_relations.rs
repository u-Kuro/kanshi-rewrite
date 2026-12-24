//! The four relation switches, as `media_filter_relations.ts` does for the web (D132). Each flag reads one
//! `media_entry` row under the alias `e` and is never `NULL`.
use rusqlite::types::Value;

use super::media_filter_clause::SqlFragment;
use crate::kernel::anilist_enums::{MediaFormat, MediaRelationType, MediaReleaseStatus, MediaType};
use crate::kernel::storage::StoredName;
use crate::slices::catalog::{MEDIA_ENTRY_TABLE, MEDIA_RELATION_TABLE};
use crate::slices::user_list::{MediaListStatus, USER_LIST_ENTRY_TABLE};

const PREQUEL_RELATION_TYPES: &[MediaRelationType] = &[MediaRelationType::Prequel];
const ADAPTATION_RELATION_TYPES: &[MediaRelationType] =
    &[MediaRelationType::Adaptation, MediaRelationType::Alternative];
const ANIME_ADAPTATION_FORMATS: &[MediaFormat] = &[
    MediaFormat::Tv,
    MediaFormat::TvShort,
    MediaFormat::Movie,
    MediaFormat::Special,
    MediaFormat::Ova,
    MediaFormat::Ona,
];
const ADAPTATION_RELEASE_STATUSES: &[MediaReleaseStatus] = &[
    MediaReleaseStatus::Finished,
    MediaReleaseStatus::Releasing,
    MediaReleaseStatus::NotYetReleased,
];
/// A title on the list with one of these statuses still counts as unseen.
const UNSEEN_USER_STATUSES: &[MediaListStatus] = &[MediaListStatus::Dropped, MediaListStatus::Planning];
const SEEN_THROUGH_USER_STATUSES: &[MediaListStatus] = &[MediaListStatus::Completed, MediaListStatus::Repeating];
/// A sequel the user already finished, repeats or dropped is not the next one to start.
const CLOSED_USER_STATUSES: &[MediaListStatus] = &[
    MediaListStatus::Completed,
    MediaListStatus::Repeating,
    MediaListStatus::Dropped,
];

/// The values as the list of an `IN` test.
fn quoted_names<Stored: StoredName>(values: &[Stored]) -> String {
    let names: Vec<&str> = values.iter().map(|value| value.wire_name()).collect();
    format!("('{}')", names.join("', '"))
}

/// Whether the library holds a related media of these relation types that `condition` holds for.
fn has_related(relation_types: &[MediaRelationType], condition: &str) -> String {
    format!(
        "EXISTS (SELECT 1 FROM {MEDIA_RELATION_TABLE} AS link
            JOIN {MEDIA_ENTRY_TABLE} AS related ON related.media_id = link.related_media_id
            WHERE link.media_id = e.media_id AND link.relation_type IN {} AND {condition})",
        quoted_names(relation_types)
    )
}

/// Whether the media under `media_alias` is on the list with a status that passes `status_test`.
fn is_listed(media_alias: &str, status_test: &str, statuses: &[MediaListStatus]) -> String {
    format!(
        "EXISTS (SELECT 1 FROM {USER_LIST_ENTRY_TABLE} AS listed
            WHERE listed.media_id = {media_alias}.media_id AND listed.list_status {status_test} {})",
        quoted_names(statuses)
    )
}

/// A prequel less popular than the title (a special or an extra) neither blocks nor unblocks it.
pub(super) fn unseen_prequel_flag() -> SqlFragment {
    let main_prequel = "related.popularity >= e.popularity";
    let seen_prequel = format!(
        "{main_prequel} AND {}",
        is_listed("related", "NOT IN", UNSEEN_USER_STATUSES)
    );
    SqlFragment::plain(format!(
        "{} AND NOT {}",
        has_related(PREQUEL_RELATION_TYPES, main_prequel),
        has_related(PREQUEL_RELATION_TYPES, &seen_prequel)
    ))
}

pub(super) fn next_sequel_flag() -> SqlFragment {
    let finished_prequel = is_listed("related", "IN", SEEN_THROUGH_USER_STATUSES);
    SqlFragment::plain(format!(
        "NOT {} AND {}",
        is_listed("e", "IN", CLOSED_USER_STATUSES),
        has_related(PREQUEL_RELATION_TYPES, &finished_prequel)
    ))
}

pub(super) fn anime_adapted_flag() -> SqlFragment {
    let released_anime = format!(
        "related.format IN {} AND related.release_status IN {}",
        quoted_names(ANIME_ADAPTATION_FORMATS),
        quoted_names(ADAPTATION_RELEASE_STATUSES)
    );
    SqlFragment::plain(format!(
        "e.media_type = '{}' AND {}",
        MediaType::Manga.wire_name(),
        has_related(ADAPTATION_RELATION_TYPES, &released_anime)
    ))
}

/// A number of the media's list entry, 0 while it is not on the list.
fn listed_number(column: &str) -> String {
    format!("coalesce((SELECT {column} FROM {USER_LIST_ENTRY_TABLE} WHERE media_id = e.media_id), 0)")
}

/// Manga has no released count before it is finished. Volumes count when the user tracks only volumes or the chapters
/// are unknown.
pub(super) fn unseen_progress_flag(released_episodes: &str) -> SqlFragment {
    let progress = listed_number("progress");
    let volumes_read = listed_number("progress_volumes");
    let completed = is_listed("e", "IN", &[MediaListStatus::Completed]);
    let finished = MediaReleaseStatus::Finished.wire_name();
    let manga = MediaType::Manga.wire_name();
    let released = format!(
        "iif(e.release_status = '{finished}', coalesce(e.episodes, 0), max(coalesce(e.previous_aired_episode, 0),
            coalesce(json_extract(?, '$.\"' || e.media_id || '\"'), 0)))"
    );
    SqlFragment {
        text: format!(
            "CASE WHEN {completed} THEN 0
                WHEN e.media_type <> '{manga}' THEN {released} > {progress}
                WHEN e.release_status IS NOT '{finished}' THEN 0
                WHEN e.chapters IS NULL OR ({progress} = 0 AND {volumes_read} > 0)
                    THEN coalesce(e.volumes, 0) > {volumes_read}
                ELSE e.chapters > {progress} END"
        ),
        parameters: vec![Value::Text(released_episodes.to_owned())],
    }
}
