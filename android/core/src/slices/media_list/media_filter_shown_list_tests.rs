//! The cases of `media_filter_shown_list.test.ts`.
use serde_json::{Value, json};

use super::media_filter_constants::{
    SHOWN_LIST_NON_CUSTOM_DISLIKED as NON_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED as NON_SEMI_DISLIKED,
};
use super::media_filter_test_support::{Library, exclude, include, include_all, inside, subject, switch};
use crate::slices::custom_dislikes::{ConditionKind, CustomDislikeField, CustomDislikeRecord, DislikeStrength};
use crate::test_support::ScratchDirectory;

fn dislike(field: CustomDislikeField, strength: DislikeStrength, condition: Value) -> CustomDislikeRecord {
    CustomDislikeRecord::new(field, strength, serde_json::from_value(condition).unwrap()).unwrap()
}

#[test]
fn the_shown_list_reads_the_custom_dislikes() {
    let scratch = ScratchDirectory::new("shown-list");
    let listed =
        |media_id, genre: &str, episodes: u32| subject(media_id, json!({ "genres": [genre], "episodes": episodes }));
    let mut library = Library::new(
        &scratch,
        vec![
            listed(1, "Action", 12),
            listed(2, "Action", 24),
            listed(3, "Comedy", 6),
            listed(4, "Drama", 12),
            listed(5, "Drama", 24),
        ],
    );
    let strong_action = dislike(
        CustomDislikeField::Genres,
        DislikeStrength::Strong,
        include(&["Action"]),
    );
    let mild_short = dislike(CustomDislikeField::Episodes, DislikeStrength::Mild, inside(1, 8));
    let off_format = dislike(CustomDislikeField::Format, DislikeStrength::Strong, include(&[]));
    let both = [strong_action.clone(), mild_short];
    let strong_only = [strong_action];
    let all: &[u32] = &[1, 2, 3, 4, 5];
    let cases: [(&str, Value, &[CustomDislikeRecord], &[u32]); 10] = [
        ("no dislikes", include(&[NON_DISLIKED]), &[], all),
        ("strong", include(&[NON_DISLIKED]), &both, &[3, 4, 5]),
        ("mild", include(&[NON_SEMI_DISLIKED]), &both, &[1, 2, 4, 5]),
        (
            "both values",
            include_all(&[NON_DISLIKED, NON_SEMI_DISLIKED]),
            &both,
            &[4, 5],
        ),
        ("strongly disliked", exclude(&[NON_DISLIKED]), &both, &[1, 2]),
        (
            "off dislike",
            include(&[NON_DISLIKED]),
            std::slice::from_ref(&off_format),
            all,
        ),
        ("off shown list", include(&[]), &both, all),
        ("skipped exclude", exclude(&[NON_DISLIKED]), &[], all),
        ("skipped mild exclude", exclude(&[NON_SEMI_DISLIKED]), &strong_only, all),
        (
            "one skipped of two",
            exclude(&[NON_SEMI_DISLIKED, NON_DISLIKED]),
            &strong_only,
            &[1, 2],
        ),
    ];
    for (name, shown_list, dislikes, expected_ids) in cases {
        library.check_with_dislikes(dislikes, &[(name, json!({ "shown_list": shown_list }), expected_ids)]);
    }
}

#[test]
fn every_dislike_field_is_a_filter_field() {
    let scratch = ScratchDirectory::new("dislike-fields");
    let mut library = Library::new(&scratch, vec![subject(1, json!({}))]);
    for field in CustomDislikeField::ALL {
        let condition = match field.condition_kind() {
            ConditionKind::Set => include(&["absent"]),
            ConditionKind::Number => inside(1_000_000, 1_000_001),
            ConditionKind::Switch => switch("yes"),
        };
        let dislikes = [dislike(*field, DislikeStrength::Strong, condition)];
        library.check_with_dislikes(
            &dislikes,
            &[("unmarked", json!({ "shown_list": include(&[NON_DISLIKED]) }), &[1])],
        );
    }
}
