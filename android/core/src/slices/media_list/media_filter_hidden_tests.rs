//! The cases of `media_filter_hidden.test.ts`.
use std::num::NonZeroU32;

use serde_json::json;

use super::media_filter_test_support::{Library, category, subject};
use crate::slices::categories::HiddenMediaMode;
use crate::test_support::ScratchDirectory;

#[test]
fn each_category_shows_its_own_hidden_view() {
    let scratch = ScratchDirectory::new("hidden-view");
    let mut library = Library::new(&scratch, (1..=6).map(|media_id| subject(media_id, json!({}))).collect());
    let all: &[u32] = &[1, 2, 3, 4, 5, 6];
    let (hide, only, show_all) = (
        HiddenMediaMode::HideHidden,
        HiddenMediaMode::ShowOnlyHidden,
        HiddenMediaMode::ShowAll,
    );
    let cases: [(HiddenMediaMode, &[u32], &[u32]); 9] = [
        (hide, &[2, 4], &[1, 3, 5, 6]),
        (only, &[2, 4], &[2, 4]),
        (show_all, &[2, 4], all),
        (hide, &[4, 5, 6], &[1, 2, 3]),
        (only, &[4, 5, 6], &[4, 5, 6]),
        (show_all, &[4, 5, 6], all),
        (hide, &[], all),
        (only, &[], &[]),
        (hide, &[2, 99], &[1, 3, 4, 5, 6]),
    ];
    for (mode, hidden_ids, expected_ids) in cases {
        let mut record = category();
        record.hidden_media_mode = mode;
        record.hidden_media_ids = hidden_ids
            .iter()
            .filter_map(|media_id| NonZeroU32::new(*media_id))
            .collect();
        assert_eq!(
            library.category_ids(&record, &[]),
            expected_ids,
            "{mode:?} {hidden_ids:?}"
        );
    }
}
