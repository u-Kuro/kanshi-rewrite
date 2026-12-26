//! The cases of `media_filter_shown_list.test.ts`.
use serde_json::{Value, json};

use super::media_filter_constants::{
    SHOWN_LIST_NON_DISLIKES as NON_DISLIKES, SHOWN_LIST_NON_MILD_DISLIKES as NON_MILD_DISLIKES,
};
use super::media_filter_test_support::{
    Library, anime_and_manga, exclude, include, include_all, inside, subject, switch,
};
use crate::kernel::storage::StoredName;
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
        ("no dislikes", include(&[NON_DISLIKES]), &[], all),
        ("strong", include(&[NON_DISLIKES]), &both, &[3, 4, 5]),
        ("mild", include(&[NON_MILD_DISLIKES]), &both, &[1, 2, 4, 5]),
        (
            "both values",
            include_all(&[NON_DISLIKES, NON_MILD_DISLIKES]),
            &both,
            &[4, 5],
        ),
        ("strongly disliked", exclude(&[NON_DISLIKES]), &both, &[1, 2]),
        (
            "off dislike",
            include(&[NON_DISLIKES]),
            std::slice::from_ref(&off_format),
            all,
        ),
        ("off shown list", include(&[]), &both, all),
        ("skipped exclude", exclude(&[NON_DISLIKES]), &[], all),
        ("skipped mild exclude", exclude(&[NON_MILD_DISLIKES]), &strong_only, all),
        (
            "one skipped of two",
            exclude(&[NON_MILD_DISLIKES, NON_DISLIKES]),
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
            &[("unmarked", json!({ "shown_list": include(&[NON_DISLIKES]) }), &[1])],
        );
    }
}

#[test]
fn a_dislike_on_a_number_only_one_media_type_has_never_marks_the_other() {
    let scratch = ScratchDirectory::new("one-type-dislikes");
    let mut library = Library::new(&scratch, anime_and_manga(6));
    for (field, unmarked_id) in [
        (CustomDislikeField::Episodes, 2),
        (CustomDislikeField::Duration, 2),
        (CustomDislikeField::Chapters, 1),
        (CustomDislikeField::Volumes, 1),
    ] {
        let dislikes = [dislike(field, DislikeStrength::Strong, inside(1, 8))];
        library.check_with_dislikes(
            &dislikes,
            &[(
                field.wire_name(),
                json!({ "shown_list": include(&[NON_DISLIKES]) }),
                &[unmarked_id],
            )],
        );
    }
}
