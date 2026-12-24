#![expect(clippy::float_cmp, reason = "the reference values are exact")]
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, percent};
use super::general_fallback::{GeneralInput, GeneralStage, build_general_recommendations, calculate_general_score};
use super::math::score_range::SCORE_FLOOR;
use super::recommendation_build::RecommendationBuild;
use super::recommendation_record::RecommendationLevel;
use crate::slices::catalog::MediaId;

const TOLERANCE: f64 = 1e-9;

fn media_with(weighted_score: Option<u8>, favourites: u32, popularity: Option<u32>) -> FeatureMedia {
    FeatureMedia {
        weighted_score: weighted_score.map(percent),
        favourites: Some(favourites),
        popularity,
        ..base_media()
    }
}

fn run_general(weighted_scores: &[u8]) -> (RecommendationBuild<'static>, Vec<(GeneralStage, f64)>) {
    let pool: Vec<FeatureMedia> = (7401..)
        .zip(weighted_scores)
        .map(|(media_id, &score)| FeatureMedia {
            media_id: MediaId::new(media_id).unwrap(),
            ..media_with(Some(score), 2000, Some(1000))
        })
        .collect();
    let input = GeneralInput {
        pool: &pool,
        user_media: &[],
        user_scores: &[],
    };
    let mut events = Vec::new();
    let build = build_general_recommendations(input, |stage, share| events.push((stage, share)));
    (build, events)
}

fn assert_near(actual: f64, expected: f64) {
    assert!((actual - expected).abs() < TOLERANCE, "{actual} is not {expected}");
}

#[test]
fn scales_the_weighted_score_by_the_share_of_favourites() {
    let cases = [
        (Some(80), 500, Some(1000), 40.0),
        (Some(60), 5000, Some(2000), 60.0),
        (Some(40), 250, Some(1000), 10.0),
        (None, 300, Some(700), SCORE_FLOOR),
        (Some(90), 0, Some(1100), SCORE_FLOOR),
        (Some(70), 400, None, SCORE_FLOOR),
        (Some(0), 900, Some(1300), SCORE_FLOOR),
    ];
    for (weighted_score, favourites, popularity, expected) in cases {
        assert_eq!(
            calculate_general_score(&media_with(weighted_score, favourites, popularity)),
            expected
        );
    }
}

#[test]
fn maps_both_scores_a_deviation_around_the_mean_without_a_model() {
    let (build, events) = run_general(&[60, 80]);
    for (record, expected) in build.records.iter().zip([10.0, 90.0]) {
        assert_near(record.predicted_score, expected);
        assert_near(record.adjusted_score, expected);
    }
    let levels: Vec<RecommendationLevel> = build.records.iter().map(|record| record.level).collect();
    assert_eq!(
        levels,
        [
            RecommendationLevel::NotRecommended,
            RecommendationLevel::AboveAllMediaMean
        ]
    );
    assert_near(build.summary.weighted_score_mode, 70.0);
    assert_eq!(build.summary.anime_popularity_mode, 1000.0);
    assert_eq!(build.summary.manga_popularity_mode, 0.0);
    assert_eq!(build.summary.novel_popularity_mode, 0.0);
    assert_eq!(build.summary.recommendation_error, None);
    assert!(build.pool_contents.is_empty() && build.rankings.is_empty() && build.title_items.is_empty());
    assert_eq!(
        events,
        [
            (GeneralStage::Scores, 0.0),
            (GeneralStage::Scores, 0.5),
            (GeneralStage::Scores, 1.0),
            (GeneralStage::Rescale, 1.0),
        ]
    );
}

#[test]
fn puts_one_title_in_the_middle_and_ranks_nothing_in_an_empty_pool() {
    let (one_title, _) = run_general(&[60]);
    assert_near(one_title.records[0].predicted_score, 50.0);
    assert_near(one_title.records[0].adjusted_score, 50.0);
    let (empty, events) = run_general(&[]);
    assert!(empty.records.is_empty());
    assert_eq!(events, [(GeneralStage::Scores, 1.0), (GeneralStage::Rescale, 1.0)]);
}
