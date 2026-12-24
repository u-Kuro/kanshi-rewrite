//! The cases of the web feature row and row key tests.
use std::num::{NonZeroU16, NonZeroU32};

use super::decimal_season_year::decimal_season_year_of;
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, percent, studio, tag};
use super::feature_row::{AffinityKey, FeatureRow, build_feature_row, media_group, row_keys};
use super::math::cluster_keys::{ClusterMethod, NumberCluster};
use crate::kernel::anilist_enums::MediaSeason;
use crate::slices::catalog::{FuzzyDate, MediaId};

const DECIMAL_SEASON_YEAR: f64 = 2005.5;
const UNKNOWN: f64 = f64::NAN;

/// NaN never equals itself, so numbers are compared as they print.
fn assert_numbers(media: &FeatureMedia, expected: [f64; 13]) {
    let row = build_feature_row(media, DECIMAL_SEASON_YEAR);
    assert_eq!(format!("{:?}", row.numbers), format!("{expected:?}"));
}

#[test]
fn every_column_of_a_row_is_mapped() {
    let media = base_media();
    let rate = 5039.0 / 4321.0;
    assert_numbers(
        &media,
        [
            80.0,
            4321.0,
            rate,
            26.0,
            UNKNOWN,
            UNKNOWN,
            3217.0,
            2.0,
            2.0,
            1.0,
            1.0,
            3.0,
            DECIMAL_SEASON_YEAR,
        ],
    );
    let row = build_feature_row(&media, DECIMAL_SEASON_YEAR);
    assert_eq!(row.media_id, media.media_id);
    assert_eq!(
        row.categories,
        ["ANIME", "TV", "FALL", "JP", "FINISHED", "LIGHT_NOVEL"].map(Some)
    );
    assert_eq!(
        row.multi_values,
        [
            vec!["Action", "Drama"],
            vec!["Mecha", "Space"],
            vec!["SEQUEL", "SIDE_STORY"],
            vec!["Studio A"],
            vec!["Studio B"],
        ]
    );
    assert_eq!(row.tag_weights, [90, 47]);
    assert_eq!(row.relation_weights, [2, 1]);
}

#[test]
fn zero_is_unknown_except_where_it_is_a_real_value() {
    let media = FeatureMedia {
        weighted_score: Some(percent(0)),
        episodes: Some(0),
        favourites: Some(0),
        genres: Vec::new(),
        tags: Vec::new(),
        studios: Vec::new(),
        relation_types: Vec::new(),
        duration: None::<NonZeroU32>,
        ..base_media()
    };
    assert_numbers(
        &media,
        [
            UNKNOWN,
            4321.0,
            0.0,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            UNKNOWN,
            0.0,
            DECIMAL_SEASON_YEAR,
        ],
    );
}

#[test]
fn there_is_no_favourites_rate_without_popularity_or_favourites() {
    for (popularity, favourites) in [(Some(0), Some(5)), (Some(10), None), (None, Some(5))] {
        let media = FeatureMedia {
            popularity,
            favourites,
            ..base_media()
        };
        assert!(build_feature_row(&media, DECIMAL_SEASON_YEAR).numbers[2].is_nan());
    }
}

#[test]
fn a_repeated_tag_or_studio_keeps_its_place_and_takes_the_later_value() {
    let media = FeatureMedia {
        tags: vec![tag("Mecha", 90), tag("Space", 47), tag("Mecha", 75)],
        studios: vec![
            studio("Studio A", true),
            studio("Studio B", false),
            studio("Studio A", false),
        ],
        ..base_media()
    };
    let row = build_feature_row(&media, DECIMAL_SEASON_YEAR);
    assert_eq!(row.multi_values[1], ["Mecha", "Space"]);
    assert_eq!(row.tag_weights, [75, 47]);
    assert!(row.multi_values[3].is_empty());
    assert_eq!(row.multi_values[4], ["Studio A", "Studio B"]);
    assert!((row.numbers[7] - 3.0).abs() < f64::EPSILON);
}

fn rendered(groups: &[Vec<AffinityKey<'_>>]) -> String {
    let group_text = |group: &Vec<AffinityKey<'_>>| {
        let keys: Vec<String> = group
            .iter()
            .map(|key| match key {
                AffinityKey::Text(name) => (*name).to_owned(),
                AffinityKey::Cluster(position) => position.to_string(),
            })
            .collect();
        keys.join(",")
    };
    groups.iter().map(group_text).collect::<Vec<_>>().join("|")
}

fn cluster(column_index: usize, method: ClusterMethod, cuts: &[f64]) -> NumberCluster {
    NumberCluster {
        column_index,
        cuts: cuts.to_vec(),
        method,
    }
}

#[test]
fn row_keys_follow_the_base_order_and_the_side_of_each_method() {
    let mut numbers = [f64::NAN; 13];
    numbers[0] = 7.5;
    numbers[1] = 40.0;
    let row = FeatureRow {
        media_id: MediaId::new(1).unwrap(),
        numbers,
        categories: [Some("ANIME"), Some("TV"), None, Some("JP"), Some("FINISHED"), None],
        multi_values: [
            vec!["Action", "Comedy"],
            vec!["Drama"],
            Vec::new(),
            Vec::new(),
            Vec::new(),
        ],
        tag_weights: Vec::new(),
        relation_weights: Vec::new(),
    };
    let clusters = [
        cluster(0, ClusterMethod::Density, &[5.0, 7.5]),
        cluster(0, ClusterMethod::Degree, &[5.0, 7.5]),
        cluster(2, ClusterMethod::Density, &[1.0]),
        cluster(1, ClusterMethod::Degree, &[10.0, 20.0, 30.0]),
        cluster(1, ClusterMethod::Density, &[]),
    ];
    assert_eq!(
        rendered(&row_keys(&row, &clusters)),
        "ANIME|TV||JP|FINISHED||Action,Comedy|Drama||||2|1||3|0"
    );
    assert_eq!(media_group(&row), "ANIME");
    let untyped = FeatureRow {
        categories: [None; 6],
        ..row
    };
    assert_eq!(media_group(&untyped), "None");
}

fn dated(season_year: u16, start_year: u16, month: Option<u8>, day: Option<u8>, season: Option<MediaSeason>) -> f64 {
    decimal_season_year_of(&FeatureMedia {
        season_year: NonZeroU16::new(season_year),
        start_date: FuzzyDate {
            year: NonZeroU16::new(start_year),
            month: month.map(|value| value.try_into().unwrap()),
            day: day.map(|value| value.try_into().unwrap()),
        },
        season,
        ..base_media()
    })
}

#[test]
fn the_season_year_counts_the_share_of_the_year_passed_at_the_start() {
    let (fall, summer, winter) = (
        Some(MediaSeason::Fall),
        Some(MediaSeason::Summer),
        Some(MediaSeason::Winter),
    );
    let cases = [
        (dated(2001, 0, Some(7), None, None), 2001.0 + 181.0 / 365.0),
        (dated(2001, 0, Some(7), Some(16), None), 2001.0 + 196.0 / 365.0),
        (dated(2001, 0, None, None, winter), 2001.0),
        (dated(2001, 0, None, None, summer), 2001.0 + 181.0 / 365.0),
        (dated(2001, 0, None, Some(16), fall), 2001.0 + 273.0 / 365.0),
        (dated(2001, 0, Some(7), None, fall), 2001.0 + 181.0 / 365.0),
        (dated(2000, 0, Some(2), None, None), 2000.0 + 31.0 / 366.0),
        (dated(2001, 1998, None, None, None), 2001.5),
        (dated(2001, 0, None, None, Some(MediaSeason::Unrecognized)), 2001.5),
        (dated(0, 1998, None, None, None), 1998.5),
    ];
    for (actual, expected) in cases {
        assert!((actual - expected).abs() < 1e-9, "{actual} is not {expected}");
    }
    assert!(dated(0, 0, Some(7), None, fall).is_nan());
}
