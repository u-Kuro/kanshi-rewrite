//! The fixture and the hand-computed ids of `media_filter_relations.test.ts`.
use std::num::NonZeroU32;

use serde_json::{Value, json};

use super::RelationAiringRow;
use super::media_filter_test_support::{Library, Subject, subject};
use crate::slices::user_list::MediaListStatus::{self, Completed, Current, Dropped, Planning};
use crate::test_support::ScratchDirectory;

const NOW_SECONDS: i64 = 1_000_000;
const AIRED_AT: i64 = 900_000;
const AIRS_SOON_AT: i64 = 1_100_000;
const AIRS_LATER_AT: i64 = 1_200_000;

const WATCHED_SERIES: u32 = 1;
const SEQUEL_OF_WATCHED: u32 = 2;
const SEQUEL_OF_UNLISTED: u32 = 3;
const SEQUEL_OF_PLANNED: u32 = 4;
const PLANNED_SERIES: u32 = 5;
const SEQUEL_OF_EXTRA: u32 = 6;
const MINOR_EXTRA: u32 = 7;
const DROPPED_SEQUEL: u32 = 8;
const ADAPTED_MANGA: u32 = 10;
const MANGA_WITH_ALTERNATIVE: u32 = 11;
const MUSIC_VIDEO: u32 = 12;
const MANGA_OF_CANCELLED_ANIME: u32 = 13;
const CANCELLED_ANIME: u32 = 14;
const VOLUME_READ_MANGA: u32 = 15;
const CHAPTER_READ_MANGA: u32 = 16;
const BEHIND_AIRED_ROW: u32 = 20;
const CAUGHT_UP_BEFORE_NEXT: u32 = 21;
const BEHIND_NEXT_ROW: u32 = 22;
const CAUGHT_UP_ON_HIATUS: u32 = 23;
const COMPLETED_WITHOUT_PROGRESS: u32 = 24;
const NOT_IN_LIBRARY: u32 = 999;

fn related(relation_type: &str, media_ids: &[u32]) -> Value {
    media_ids
        .iter()
        .map(|media_id| json!({ "relation_type": relation_type, "related_media_id": media_id }))
        .collect()
}

fn media(media_id: u32, popularity: u32, changes: Value) -> Subject {
    let mut entry = json!({ "popularity": popularity });
    if let (Some(fields), Value::Object(changes)) = (entry.as_object_mut(), changes) {
        fields.extend(changes);
    }
    subject(media_id, entry)
}

fn listed(media: Subject, status: MediaListStatus, progress: u32) -> Subject {
    media.on_list(status, 0).reached(progress, 0)
}

fn followed_airing(media_id: u32, progress: u32) -> Subject {
    listed(
        media(media_id, 0, json!({ "release_status": "RELEASING" })),
        Current,
        progress,
    )
}

fn finished_season(media_id: u32, popularity: u32, relations: &Value) -> Subject {
    let changes = json!({ "release_status": "FINISHED", "episodes": 12, "format": "TV", "relations": relations });
    media(media_id, popularity, changes)
}

fn long_finished_manga(media_id: u32) -> Subject {
    let changes = json!({ "type": "MANGA", "release_status": "FINISHED", "chapters": 100, "volumes": 10 });
    media(media_id, 0, changes)
}

fn franchises() -> Vec<Subject> {
    let prequel = |media_ids: &[u32]| json!({ "relations": related("PREQUEL", media_ids) });
    vec![
        listed(finished_season(WATCHED_SERIES, 100, &json!([])), Completed, 12),
        finished_season(SEQUEL_OF_WATCHED, 80, &related("PREQUEL", &[WATCHED_SERIES])),
        media(SEQUEL_OF_UNLISTED, 60, prequel(&[SEQUEL_OF_WATCHED])),
        media(SEQUEL_OF_PLANNED, 50, prequel(&[PLANNED_SERIES])),
        listed(
            media(
                PLANNED_SERIES,
                90,
                json!({ "release_status": "RELEASING", "previous_aired_episode": 3 }),
            ),
            Planning,
            0,
        ),
        media(SEQUEL_OF_EXTRA, 40, prequel(&[MINOR_EXTRA, NOT_IN_LIBRARY])),
        media(MINOR_EXTRA, 5, json!({})),
        listed(media(DROPPED_SEQUEL, 20, prequel(&[WATCHED_SERIES])), Dropped, 0),
    ]
}

fn books_and_adaptations() -> Vec<Subject> {
    let finished_manga = |changes: Value| {
        let mut entry = json!({ "type": "MANGA", "release_status": "FINISHED" });
        if let (Some(fields), Value::Object(changes)) = (entry.as_object_mut(), changes) {
            fields.extend(changes);
        }
        entry
    };
    let adapted = finished_manga(json!({ "chapters": 50, "relations": related("ADAPTATION", &[SEQUEL_OF_WATCHED]) }));
    let cancelled = finished_manga(json!({ "volumes": 3, "relations": related("ADAPTATION", &[CANCELLED_ANIME]) }));
    let alternative = json!({
        "type": "MANGA", "release_status": "RELEASING", "chapters": 50,
        "relations": related("ALTERNATIVE", &[MUSIC_VIDEO]),
    });
    let music = json!({ "format": "MUSIC", "release_status": "FINISHED", "episodes": 1 });
    vec![
        listed(media(ADAPTED_MANGA, 0, adapted), Current, 50),
        media(MANGA_WITH_ALTERNATIVE, 0, alternative),
        media(MUSIC_VIDEO, 0, music),
        media(MANGA_OF_CANCELLED_ANIME, 0, cancelled),
        media(
            CANCELLED_ANIME,
            0,
            json!({ "format": "TV", "release_status": "CANCELLED" }),
        ),
        long_finished_manga(VOLUME_READ_MANGA)
            .on_list(Current, 0)
            .reached(0, 10),
        listed(long_finished_manga(CHAPTER_READ_MANGA), Current, 40),
    ]
}

fn airing_and_finished() -> Vec<Subject> {
    let hiatus = json!({ "release_status": "HIATUS", "previous_aired_episode": 8 });
    vec![
        followed_airing(BEHIND_AIRED_ROW, 4),
        followed_airing(CAUGHT_UP_BEFORE_NEXT, 5),
        followed_airing(BEHIND_NEXT_ROW, 4),
        listed(media(CAUGHT_UP_ON_HIATUS, 0, hiatus), Current, 8),
        listed(finished_season(COMPLETED_WITHOUT_PROGRESS, 0, &json!([])), Completed, 0),
    ]
}

fn airing_row(media_id: u32, episode: u32, airing_at_seconds: i64) -> RelationAiringRow {
    RelationAiringRow {
        media_id: NonZeroU32::new(media_id).unwrap(),
        episode,
        airing_at_seconds,
    }
}

#[test]
fn the_relation_switches_keep_the_media_the_web_keeps() {
    let scratch = ScratchDirectory::new("filter-relations");
    let mut subjects = franchises();
    subjects.extend(books_and_adaptations());
    subjects.extend(airing_and_finished());
    let subject_count = subjects.len();
    let airing_rows = [
        airing_row(BEHIND_AIRED_ROW, 5, AIRED_AT),
        airing_row(CAUGHT_UP_BEFORE_NEXT, 6, AIRS_SOON_AT),
        airing_row(BEHIND_NEXT_ROW, 7, AIRS_LATER_AT),
        airing_row(BEHIND_NEXT_ROW, 6, AIRS_SOON_AT),
    ];
    let library = Library::new(&scratch, subjects).with_airing_rows(&airing_rows, NOW_SECONDS);
    let switched_on = |field: &str| json!({ field: { "condition_kind": "switch", "state": "yes" } });
    library.check(&[
        (
            "unseen prequel",
            switched_on("unseen_prequel"),
            &[SEQUEL_OF_UNLISTED, SEQUEL_OF_PLANNED],
        ),
        ("next sequel", switched_on("next_sequel"), &[SEQUEL_OF_WATCHED]),
        ("anime adapted", switched_on("anime_adapted"), &[ADAPTED_MANGA]),
        (
            "unseen progress",
            switched_on("unseen_progress"),
            &[
                SEQUEL_OF_WATCHED,
                PLANNED_SERIES,
                MUSIC_VIDEO,
                MANGA_OF_CANCELLED_ANIME,
                CHAPTER_READ_MANGA,
                BEHIND_AIRED_ROW,
                BEHIND_NEXT_ROW,
            ],
        ),
    ]);
    let without_anime = json!({ "anime_adapted": { "condition_kind": "switch", "state": "no" } });
    assert_eq!(library.passing_count(&without_anime), subject_count - 1);
}
