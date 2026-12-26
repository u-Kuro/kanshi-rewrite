//! The cases of `media_filter_engine.test.ts`, without the title search.
use serde_json::{Value, json};

use super::media_filter_test_support::{
    Library, Subject, bound, exclude, exclusive, include, include_all, inside, or_missing, outside, subject, switch,
};
use crate::test_support::ScratchDirectory;

fn year_only(year: u16) -> Value {
    json!({ "year": year, "month": null, "day": null })
}

fn tag(name: &str, rank: u8) -> Value {
    json!({ "name": name, "rank": rank, "category": "fixture category" })
}

fn subjects() -> Vec<Subject> {
    vec![
        subject(
            1,
            json!({
                "format": "TV", "release_status": "FINISHED", "country_of_origin": "JP", "season": "SPRING",
                "source": "MANGA", "genres": ["Action", "Comedy"],
                "tags": [tag("fixture tag one", 90), tag("fixture tag two", 80)],
                "relations": [{ "relation_type": "SEQUEL", "related_media_id": 2 }],
                "episodes": 12, "weighted_score": 80, "popularity": 500, "trending": 10, "favourites": 100,
                "season_year": 2020, "start_date": year_only(2020), "end_date": year_only(2020), "is_licensed": true,
            }),
        )
        .with_details(Some(24), true),
        subject(
            2,
            json!({
                "format": "MOVIE", "release_status": "FINISHED", "country_of_origin": "JP", "source": "ORIGINAL",
                "genres": ["Drama"], "episodes": 1, "weighted_score": 90, "popularity": 900, "favourites": 300,
                "start_date": year_only(2015), "end_date": year_only(2015), "is_licensed": false,
            }),
        )
        .with_details(Some(110), false),
        subject(
            3,
            json!({
                "type": "MANGA", "format": "MANGA", "release_status": "RELEASING", "country_of_origin": "KR",
                "genres": ["Action", "Romance"], "chapters": 150, "volumes": 12, "weighted_score": 70,
                "popularity": 300, "trending": 5, "favourites": 50, "start_date": year_only(2018),
            }),
        ),
        subject(
            4,
            json!({
                "format": "TV", "release_status": "RELEASING", "country_of_origin": "JP", "season": "FALL",
                "source": "LIGHT_NOVEL", "genres": ["Comedy"], "episodes": 24, "popularity": 100, "trending": 20,
                "favourites": 10, "season_year": 2023, "start_date": year_only(2023), "is_licensed": true,
            }),
        )
        .with_details(None, true),
        subject(
            5,
            json!({
                "type": "MANGA", "format": "ONE_SHOT", "release_status": "FINISHED", "country_of_origin": "JP",
                "source": "ORIGINAL", "chapters": 1, "volumes": 1, "weighted_score": 60, "popularity": 50,
                "favourites": 5, "start_date": year_only(2010), "end_date": year_only(2010), "is_licensed": false,
            }),
        )
        .with_details(None, false),
        subject(
            6,
            json!({
                "format": "OVA", "release_status": "CANCELLED", "country_of_origin": "CN", "season": "WINTER",
                "source": "WEB_NOVEL", "genres": ["Romance", "Drama"], "episodes": 3, "weighted_score": 85,
                "popularity": 700, "trending": 3, "favourites": 200, "season_year": 2021,
                "start_date": year_only(2021), "end_date": year_only(2021), "is_licensed": true,
            }),
        )
        .with_details(Some(45), true),
    ]
}

#[test]
fn set_filters_pass_what_the_web_passes() {
    let scratch = ScratchDirectory::new("engine-sets");
    Library::new(&scratch, subjects()).check(&[
        ("default filters pass everything", json!({}), &[1, 2, 3, 4, 5, 6]),
        (
            "match any filter pools the named genres and format",
            json!({
                "match_any_filter": include(&["genres", "format"]),
                "genres": include(&["Action", "Drama"]),
                "format": include(&["TV", "MOVIE"])
            }),
            &[1, 2, 3, 4, 6],
        ),
        (
            "match any filter keeps a named exclusion on its own",
            json!({
                "match_any_filter": include(&["genres", "format"]),
                "genres": include(&["Action", "Drama"]),
                "format": exclude(&["TV", "MOVIE"])
            }),
            &[3, 6],
        ),
        ("type include", json!({ "type": include(&["ANIME"]) }), &[1, 2, 4, 6]),
        ("type exclude", json!({ "type": exclude(&["ANIME"]) }), &[3, 5]),
        ("format", json!({ "format": include(&["TV", "MOVIE"]) }), &[1, 2, 4]),
        (
            "release status",
            json!({ "release_status": include(&["RELEASING"]) }),
            &[3, 4],
        ),
        (
            "country",
            json!({ "country_of_origin": include(&["JP"]) }),
            &[1, 2, 4, 5],
        ),
        (
            "season include",
            json!({ "season": include(&["SPRING", "FALL"]) }),
            &[1, 4],
        ),
        (
            "season exclude",
            json!({ "season": exclude(&["SPRING"]) }),
            &[2, 3, 4, 5, 6],
        ),
        ("source include", json!({ "source": include(&["ORIGINAL"]) }), &[2, 5]),
        (
            "source exclude",
            json!({ "source": exclude(&["ORIGINAL"]) }),
            &[1, 3, 4, 6],
        ),
        (
            "genres any",
            json!({ "genres": include(&["Action", "Drama"]) }),
            &[1, 2, 3, 6],
        ),
        (
            "genres all",
            json!({ "genres": include_all(&["Action", "Comedy"]) }),
            &[1],
        ),
        (
            "genres exclude",
            json!({ "genres": exclude(&["Comedy"]) }),
            &[2, 3, 5, 6],
        ),
        (
            "a value is never SQL",
            json!({ "genres": include(&["') OR 1=1 --"]) }),
            &[],
        ),
        (
            "two filters",
            json!({ "type": include(&["ANIME"]), "format": include(&["TV"]) }),
            &[1, 4],
        ),
    ]);
}

#[test]
fn span_edges_and_single_edge_comparisons_pass_what_the_web_passes() {
    let scratch = ScratchDirectory::new("engine-comparisons");
    Library::new(&scratch, subjects()).check(&[
        (
            "inside keeps its edges",
            json!({ "episodes": inside(12, 24) }),
            &[1, 3, 4, 5],
        ),
        (
            "exclusive inside",
            json!({ "episodes": exclusive(inside(12, 24)) }),
            &[3, 5],
        ),
        (
            "outside keeps its edges",
            json!({ "episodes": outside(3, 12) }),
            &[1, 2, 3, 4, 5, 6],
        ),
        (
            "exclusive outside",
            json!({ "episodes": exclusive(outside(3, 12)) }),
            &[2, 3, 4, 5],
        ),
        (
            "greater than",
            json!({ "episodes": bound("greater_than", 12) }),
            &[3, 4, 5],
        ),
        (
            "greater or equal",
            json!({ "episodes": bound("greater_or_equal", 12) }),
            &[1, 3, 4, 5],
        ),
        ("less than", json!({ "episodes": bound("less_than", 3) }), &[2, 3, 5]),
        (
            "less or equal",
            json!({ "episodes": bound("less_or_equal", 3) }),
            &[2, 3, 5, 6],
        ),
    ]);
}

#[test]
fn number_and_switch_filters_pass_what_the_web_passes() {
    let scratch = ScratchDirectory::new("engine-numbers");
    Library::new(&scratch, subjects()).check(&[
        ("episodes inside", json!({ "episodes": inside(10, 24) }), &[1, 3, 4, 5]),
        (
            "episodes inside or missing",
            json!({ "episodes": or_missing(inside(10, 24)) }),
            &[1, 3, 4, 5],
        ),
        (
            "episodes outside",
            json!({ "episodes": outside(4, 20) }),
            &[2, 3, 4, 5, 6],
        ),
        (
            "episodes outside or missing",
            json!({ "episodes": or_missing(outside(4, 20)) }),
            &[2, 3, 4, 5, 6],
        ),
        (
            "weighted score",
            json!({ "weighted_score": inside(80, 90) }),
            &[1, 2, 6],
        ),
        ("start year", json!({ "start_year": inside(2015, 2020) }), &[1, 2, 3]),
        ("end year", json!({ "end_year": inside(2000, 2030) }), &[1, 2, 5, 6]),
        (
            "end year or missing",
            json!({ "end_year": or_missing(inside(2000, 2030)) }),
            &[1, 2, 3, 4, 5, 6],
        ),
        ("genre count", json!({ "genre_count": inside(2, 2) }), &[1, 3, 6]),
        ("duration", json!({ "duration": inside(24, 60) }), &[1, 3, 5, 6]),
        (
            "duration or missing",
            json!({ "duration": or_missing(inside(24, 60)) }),
            &[1, 3, 4, 5, 6],
        ),
        ("trending zero", json!({ "trending": inside(0, 0) }), &[2, 5]),
        ("tag count", json!({ "tag_count": inside(2, 5) }), &[1]),
        ("licensed", json!({ "licensed": switch("yes") }), &[1, 4, 6]),
        ("not licensed", json!({ "licensed": switch("no") }), &[2, 5]),
        ("trailer", json!({ "has_trailer": switch("yes") }), &[1, 4, 6]),
        ("no trailer", json!({ "has_trailer": switch("no") }), &[2, 5]),
    ]);
}
