//! The cases of `media_filter_engine_facets.test.ts`.
use serde_json::{Value, json};

use super::media_filter_test_support::{
    Library, REFERENCE_CLOCK_YEAR, Subject, anime_and_manga, exclude, include, include_all, inside,
    season_index_of_month, subject,
};
use crate::test_support::ScratchDirectory;

fn tag(order: &str, rank: u8) -> Value {
    json!({ "name": format!("tag {order}"), "rank": rank, "category": format!("category {order}") })
}

fn studio(name: &str, is_main: bool) -> Value {
    json!({ "name": name, "is_main": is_main, "is_animation_studio": true })
}

#[test]
fn a_tag_filter_reads_every_tag_name() {
    let scratch = ScratchDirectory::new("facet-tags");
    let subjects = vec![
        subject(1, json!({ "tags": [tag("first", 90), tag("second", 40)] })),
        subject(2, json!({ "tags": [tag("first", 30)] })),
        subject(3, json!({ "tags": [tag("second", 70)] })),
        subject(4, json!({})),
    ];
    Library::new(&scratch, subjects).check(&[
        ("include first", json!({ "tags": include(&["tag first"]) }), &[1, 2]),
        ("include second", json!({ "tags": include(&["tag second"]) }), &[1, 3]),
        ("exclude first", json!({ "tags": exclude(&["tag first"]) }), &[3, 4]),
        ("exclude second", json!({ "tags": exclude(&["tag second"]) }), &[2, 4]),
    ]);
}

#[test]
fn main_and_credited_studios_are_separate_filters() {
    let scratch = ScratchDirectory::new("facet-studios");
    let subjects = vec![
        subject(1, json!({ "studios": [studio("alpha", true), studio("beta", false)] })),
        subject(2, json!({ "studios": [studio("beta", true)] })),
        subject(3, json!({ "studios": [studio("alpha", false)] })),
        subject(4, json!({})),
    ];
    Library::new(&scratch, subjects).check(&[
        ("main beta", json!({ "main_studios": include(&["beta"]) }), &[2]),
        ("credited beta", json!({ "credited_studios": include(&["beta"]) }), &[1]),
        ("main alpha", json!({ "main_studios": include(&["alpha"]) }), &[1]),
        (
            "credited alpha",
            json!({ "credited_studios": include(&["alpha"]) }),
            &[3],
        ),
        (
            "not main alpha",
            json!({ "main_studios": exclude(&["alpha"]) }),
            &[2, 3, 4],
        ),
        (
            "not credited alpha",
            json!({ "credited_studios": exclude(&["alpha"]) }),
            &[1, 2, 4],
        ),
    ]);
}

fn seasonal(media_id: u32, season: Option<&str>, season_year: Option<u16>, release_status: &str) -> Subject {
    subject(
        media_id,
        json!({ "season": season, "season_year": season_year, "release_status": release_status }),
    )
}

#[test]
fn relative_seasons_follow_the_clock() {
    let scratch = ScratchDirectory::new("facet-seasons");
    let this_year = Some(REFERENCE_CLOCK_YEAR);
    let last_year = Some(REFERENCE_CLOCK_YEAR - 1);
    let subjects = vec![
        seasonal(1, Some("SPRING"), this_year, "FINISHED"),
        seasonal(2, Some("SUMMER"), this_year, "NOT_YET_RELEASED"),
        seasonal(3, Some("WINTER"), Some(REFERENCE_CLOCK_YEAR + 1), "NOT_YET_RELEASED"),
        seasonal(4, Some("WINTER"), this_year, "FINISHED"),
        seasonal(5, Some("WINTER"), this_year, "RELEASING"),
        seasonal(6, Some("FALL"), last_year, "RELEASING"),
        seasonal(7, Some("FALL"), last_year, "FINISHED"),
        seasonal(8, Some("FALL"), last_year, "NOT_YET_RELEASED"),
        seasonal(9, None, this_year, "FINISHED"),
        seasonal(10, Some("SPRING"), None, "FINISHED"),
        seasonal(11, Some("UNRECOGNIZED"), this_year, "FINISHED"),
    ];
    let every = [
        "current_season",
        "next_season",
        "previous_season",
        "ongoing_seasons",
        "future_seasons",
        "past_seasons",
    ];
    let chosen = |choice: Value| json!({ "relative_seasons": choice });
    Library::new(&scratch, subjects).check(&[
        ("current", chosen(include(&["current_season"])), &[1]),
        ("next", chosen(include(&["next_season"])), &[2]),
        ("previous", chosen(include(&["previous_season"])), &[4, 5]),
        ("future", chosen(include(&["future_seasons"])), &[2, 3]),
        ("past", chosen(include(&["past_seasons"])), &[4, 5, 6, 7, 8]),
        ("ongoing", chosen(include(&["ongoing_seasons"])), &[1, 5, 6, 8]),
        (
            "next and future",
            chosen(include_all(&["next_season", "future_seasons"])),
            &[2],
        ),
        (
            "previous and ongoing",
            chosen(include_all(&["previous_season", "ongoing_seasons"])),
            &[5],
        ),
        ("every choice", chosen(include(&every)), &[1, 2, 3, 4, 5, 6, 7, 8]),
        (
            "not current",
            chosen(exclude(&["current_season"])),
            &[2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        ),
        ("not past", chosen(exclude(&["past_seasons"])), &[1, 2, 3, 9, 10, 11]),
    ]);
}

#[test]
fn each_quarter_of_the_year_is_a_season() {
    for (month, season_index) in [
        (1, 8104),
        (3, 8104),
        (4, 8105),
        (6, 8105),
        (7, 8106),
        (9, 8106),
        (10, 8107),
        (12, 8107),
    ] {
        assert_eq!(season_index_of_month(month), season_index, "month {month}");
    }
}

#[test]
fn the_model_result_filters_leave_out_a_media_without_a_result() {
    let scratch = ScratchDirectory::new("facet-model-result");
    let library = Library::new(&scratch, vec![subject(1, json!({})), subject(2, json!({}))]);
    library.insert_score(1, 8.0, 4.0);
    library.check(&[
        ("score", json!({ "score": inside(8, 8) }), &[1]),
        ("adjusted score", json!({ "adjusted_score": inside(8, 8) }), &[]),
    ]);
}

#[test]
fn a_number_only_one_media_type_has_hides_nothing_of_the_other() {
    let scratch = ScratchDirectory::new("facet-one-type-numbers");
    let library = Library::new(&scratch, anime_and_manga(12));
    let unreached = || inside(100, 200);
    library.check(&[
        ("episodes", json!({ "episodes": unreached() }), &[2]),
        ("duration", json!({ "duration": unreached() }), &[2]),
        ("chapters", json!({ "chapters": unreached() }), &[1]),
        ("volumes", json!({ "volumes": unreached() }), &[1]),
    ]);
}
