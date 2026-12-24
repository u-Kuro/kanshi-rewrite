use serde_json::{Value, json};

use super::*;
use crate::kernel::anilist_enums::{MediaRelationType, MediaSource};

fn mixed_page_media() -> Vec<Value> {
    let page: Value = serde_json::from_str(include_str!(
        "../../../../../contracts/anilist/fixtures/media_page_mixed.handwritten.json"
    ))
    .unwrap();
    page["Page"]["media"].as_array().unwrap().clone()
}

#[test]
fn adapts_and_skips_the_shared_mixed_page() {
    let outcomes: Vec<_> = mixed_page_media()
        .iter()
        .map(|raw_media| match adapt_media_object(raw_media) {
            Ok(adapted) => (adapted.entry.media_id.get(), "adapted"),
            Err(skipped) => (skipped.media_id.map_or(0, MediaId::get), skipped.failed_field_name),
        })
        .collect();
    assert_eq!(
        outcomes,
        [
            (1, "adapted"),
            (0, "media"),
            (2, "coverImage"),
            (3, "adapted"),
            (0, "id"),
            (4, "adapted"),
            (5, "type"),
            (6, "updatedAt"),
            (7, "coverImage"),
        ]
    );
}

#[test]
fn keeps_the_record_when_only_optional_parts_are_bad() {
    let adapted = adapt_media_object(&json!({
        "id": 9, "updatedAt": 1, "type": "MANGA", "source": "TELEPATHY",
        "coverImage": { "large": "https://a.example/c.png" },
        "weightedScore": 101, "popularity": -1, "idMal": 0, "genres": ["Drama", "", 3],
        "tags": [{ "name": "a", "rank": 50, "category": "c", "extra": 1 }, { "name": "b" }],
        "studios": { "edges": [{ "isMain": true, "node": { "name": "s", "isAnimationStudio": false } }, null] },
        "relations": { "edges": [
            { "relationType": "SAME_UNIVERSE", "node": { "id": 2 } },
            { "relationType": "REBOOT", "node": { "id": 3 } },
            { "relationType": "REBOOT", "node": {} },
        ] },
        "trailer": { "id": "x", "site": "youtube", "thumbnail": "no" },
    }))
    .unwrap();
    let entry = adapted.entry;
    assert_eq!(entry.source, Some(MediaSource::Unrecognized));
    assert!(entry.weighted_score.is_none() && entry.id_mal.is_none());
    assert_eq!(entry.popularity, 0);
    assert_eq!((entry.genres.len(), entry.tags.len(), entry.studios.len()), (1, 1, 1));
    let relation_types: Vec<_> = entry.relations.iter().map(|relation| relation.relation_type).collect();
    assert_eq!(
        relation_types,
        [MediaRelationType::SameUniverse, MediaRelationType::Unrecognized]
    );
    let reported: Vec<_> = adapted
        .unrecognized_values
        .iter()
        .map(|value| (value.field_name, value.raw_text.as_str()))
        .collect();
    assert_eq!(reported, [("source", "TELEPATHY"), ("relationType", "REBOOT")]);
    assert!(
        adapted
            .details
            .trailer
            .is_some_and(|trailer| trailer.thumbnail.is_none())
    );
}
