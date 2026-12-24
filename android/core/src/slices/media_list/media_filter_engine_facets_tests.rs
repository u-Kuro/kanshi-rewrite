//! The cases of `media_filter_engine_facets.test.ts`.
use serde_json::{Value, json};

use super::media_filter_test_support::{
    Library, REFERENCE_CLOCK_YEAR, Subject, exclude, include, include_all, inside, outside, season_index_of_month,
    subject,
};
use crate::test_support::ScratchDirectory;

fn tag(order: &str, rank: u8) -> Value {
    json!({ "name": format!("tag {order}"), "rank": rank, "category": format!("category {order}") })
}

fn studio(name: &str, is_main: bool) -> Value {
    json!({ "name": name, "is_main": is_main, "is_animation_studio": true })
}

#[test]
fn a_tag_counts_only_inside_the_rank_range() {
    let scratch = ScratchDirectory::new("facet-tags");
    let subjects = vec![
        subject(1, json!({ "tags": [tag("first", 90), tag("second", 40)] })),
        subject(2, json!({ "tags": [tag("first", 30)] })),
        subject(3, json!({ "tags": [tag("second", 70)] })),
        subject(4, json!({})),
    ];
    let ranked = inside(50, 100);
    let unranked = outside(50, 100);
    Library::new(&scratch, subjects).check(&[
        (
            "include inside",
            json!({ "tags": include(&["tag second"]), "tag_rank": ranked }),
            &[3],
        ),
        (
            "include outside",
            json!({ "tags": include(&["tag first"]), "tag_rank": unranked }),
            &[2],
        ),
        (
            "exclude inside",
            json!({ "tags": exclude(&["tag first"]), "tag_rank": ranked }),
            &[2, 3, 4],
        ),
        (
            "exclude outside",
            json!({ "tags": exclude(&["tag second"]), "tag_rank": unranked }),
            &[2, 3, 4],
        ),
        ("every rank", json!({ "tags": include(&["tag first"]) }), &[1, 2]),
        ("rank alone", json!({ "tag_rank": ranked }), &[1, 2, 3, 4]),
        (
            "category inside",
            json!({ "tag_categories": include(&["category second"]), "tag_rank": ranked }),
            &[3],
        ),
        (
            "category outside",
            json!({ "tag_categories": include(&["category first"]), "tag_rank": unranked }),
            &[2],
        ),
        (
            "category exclude",
            json!({ "tag_categories": exclude(&["category first"]), "tag_rank": ranked }),
            &[2, 3, 4],
        ),
        (
            "category",
            json!({ "tag_categories": include(&["category second"]) }),
            &[1, 3],
        ),
    ]);
}

#[test]
fn the_studio_role_decides_whether_a_supporting_credit_counts() {
    let scratch = ScratchDirectory::new("facet-studios");
    let subjects = vec![
        subject(1, json!({ "studios": [studio("alpha", true), studio("beta", false)] })),
        subject(2, json!({ "studios": [studio("beta", true)] })),
        subject(3, json!({ "studios": [studio("alpha", false)] })),
        subject(4, json!({})),
    ];
    let main = "main_only";
    Library::new(&scratch, subjects).check(&[
        (
            "main beta",
            json!({ "studio_role": main, "studios": include(&["beta"]) }),
            &[2],
        ),
        ("any beta", json!({ "studios": include(&["beta"]) }), &[1, 2]),
        (
            "main alpha",
            json!({ "studio_role": main, "studios": include(&["alpha"]) }),
            &[1],
        ),
        ("any alpha", json!({ "studios": include(&["alpha"]) }), &[1, 3]),
        (
            "not main alpha",
            json!({ "studio_role": main, "studios": exclude(&["alpha"]) }),
            &[2, 3, 4],
        ),
        ("no alpha", json!({ "studios": exclude(&["alpha"]) }), &[2, 4]),
    ]);
}

#[test]
fn relation_types_are_matched() {
    let scratch = ScratchDirectory::new("facet-relations");
    let related = |types: &[&str]| {
        let relations: Vec<Value> = types
            .iter()
            .map(|relation_type| json!({ "relation_type": relation_type, "related_media_id": 100 }))
            .collect();
        json!({ "relations": relations })
    };
    let subjects = vec![
        subject(1, related(&["SEQUEL", "PREQUEL"])),
        subject(2, related(&["SEQUEL"])),
        subject(3, related(&["ADAPTATION"])),
        subject(4, json!({})),
    ];
    Library::new(&scratch, subjects).check(&[
        (
            "any",
            json!({ "relation_types": include(&["SEQUEL", "PREQUEL"]) }),
            &[1, 2],
        ),
        (
            "all",
            json!({ "relation_types": include_all(&["SEQUEL", "PREQUEL"]) }),
            &[1],
        ),
        (
            "other pair",
            json!({ "relation_types": include(&["PREQUEL", "ADAPTATION"]) }),
            &[1, 3],
        ),
        ("exclude", json!({ "relation_types": exclude(&["SEQUEL"]) }), &[3, 4]),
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
