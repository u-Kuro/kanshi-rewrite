//! The cases of `media_filter_user_facets.test.ts`.
use serde_json::json;

use super::media_filter_test_support::{Library, exclude, include, inside, or_missing, outside, subject};
use crate::slices::user_list::MediaListStatus;
use crate::test_support::ScratchDirectory;

#[test]
fn status_and_score_read_the_user_list() {
    let scratch = ScratchDirectory::new("facet-user");
    let listed = |media_id, status, score| subject(media_id, json!({})).on_list(status, score);
    let subjects = vec![
        listed(1, MediaListStatus::Current, 80),
        listed(2, MediaListStatus::Completed, 90),
        listed(3, MediaListStatus::Completed, 0),
        listed(4, MediaListStatus::Dropped, 40),
        listed(5, MediaListStatus::Planning, 0),
        subject(6, json!({})),
    ];
    let status = |choice| json!({ "user_status": choice });
    let score = |choice| json!({ "user_score": choice });
    Library::new(&scratch, subjects).check(&[
        ("completed", status(include(&["COMPLETED"])), &[2, 3]),
        (
            "current or planning",
            status(include(&["CURRENT", "PLANNING"])),
            &[1, 5],
        ),
        ("not on list", status(include(&["NOT_ON_LIST"])), &[6]),
        (
            "dropped or not on list",
            status(include(&["DROPPED", "NOT_ON_LIST"])),
            &[4, 6],
        ),
        ("nobody", status(include(&["PAUSED"])), &[]),
        ("not completed", status(exclude(&["COMPLETED"])), &[1, 4, 5, 6]),
        ("listed", status(exclude(&["NOT_ON_LIST"])), &[1, 2, 3, 4, 5]),
        (
            "active",
            status(exclude(&["COMPLETED", "DROPPED", "NOT_ON_LIST"])),
            &[1, 5],
        ),
        ("exclude nobody", status(exclude(&["PAUSED"])), &[1, 2, 3, 4, 5, 6]),
        ("mid scores", score(inside(50, 100)), &[1, 2]),
        ("mid or missing", score(or_missing(inside(50, 100))), &[1, 2, 3, 5, 6]),
        ("outside mid", score(outside(50, 100)), &[4]),
        (
            "outside mid or missing",
            score(or_missing(outside(50, 100))),
            &[3, 4, 5, 6],
        ),
        ("low scores", score(inside(10, 60)), &[4]),
        ("outside low", score(outside(10, 60)), &[1, 2]),
        ("unscored is not zero", score(inside(0, 20)), &[]),
        ("only missing", score(or_missing(inside(0, 20))), &[3, 5, 6]),
        (
            "status and score",
            json!({ "user_status": include(&["COMPLETED"]), "user_score": inside(50, 100) }),
            &[2],
        ),
    ]);
}
