//! The cases of the web score, level, error and label tests.
use super::adjusted_score::calculate_adjusted_score;
use super::math::nmae_percent::calculate_nmae_percent;
use super::math::score_range::{SCORE_FLOOR, UserScoreRange};
use super::number_range_labels::number_range_labels;
use super::recommendation_record::{RecommendationCandidate, RecommendationLevel, assign_recommendation_levels};
use super::score_modes::{
    MediaScoreModes, PopularityKind, PopularityModes, ScoreSource, collect_media_score_modes, format_popularity_kind,
    positive_finite,
};
use crate::kernel::anilist_enums::MediaFormat;

fn source(format: Option<MediaFormat>, weighted_score: Option<f64>, popularity: Option<f64>) -> ScoreSource {
    ScoreSource {
        format,
        weighted_score,
        popularity,
    }
}

#[test]
fn scores_are_lowered_below_the_modes_of_the_pool() {
    let modes = MediaScoreModes {
        weighted_score_mode: 80.0,
        popularity_mode_by_kind: PopularityModes {
            anime: 1000.0,
            manga: 4000.0,
            novel: 2000.0,
        },
        maximum_popularity_mode: 4000.0,
    };
    let television = Some(MediaFormat::Tv);
    let cases = [
        (source(television, Some(40.0), None), 10.0, 5.0),
        (source(television, Some(80.0), None), 10.0, 10.0),
        (source(television, Some(100.0), None), 10.0, 10.0),
        (source(television, None, Some(500.0)), 10.0, 5.0),
        (source(television, None, Some(2000.0)), 10.0, 10.0),
        (source(television, Some(40.0), Some(500.0)), 10.0, 2.5),
        (source(television, Some(40.0), Some(500.0)), 0.0, SCORE_FLOOR),
        (source(television, None, None), 10.0, SCORE_FLOOR),
        (source(None, None, Some(2000.0)), 10.0, 5.0),
        (source(Some(MediaFormat::Novel), None, Some(1000.0)), 10.0, 5.0),
    ];
    for (media, score, adjusted) in cases {
        let found = calculate_adjusted_score(score, media, &modes);
        assert!((found - adjusted).abs() <= 0.0, "{media:?}: {found}");
    }
    let without_weighted_mode = MediaScoreModes {
        weighted_score_mode: 0.0,
        ..modes
    };
    let media = source(television, Some(40.0), Some(500.0));
    let found = calculate_adjusted_score(10.0, media, &without_weighted_mode);
    assert!((found - 5.0).abs() <= 0.0, "{found}");
}

#[test]
fn modes_count_only_positive_numbers_and_each_kind_apart() {
    let pool = [
        source(Some(MediaFormat::Tv), Some(80.0), Some(1000.0)),
        source(Some(MediaFormat::Movie), Some(60.0), Some(3000.0)),
        source(Some(MediaFormat::Manga), Some(70.0), Some(200.0)),
        source(Some(MediaFormat::Novel), Some(0.0), Some(400.0)),
        source(None, Some(90.0), Some(5000.0)),
        source(Some(MediaFormat::OneShot), None, Some(600.0)),
        source(Some(MediaFormat::Music), Some(50.0), Some(50.0)),
        source(Some(MediaFormat::Tv), Some(70.0), Some(0.0)),
        source(Some(MediaFormat::Ova), Some(f64::NAN), Some(2000.0)),
    ];
    let expected = MediaScoreModes {
        weighted_score_mode: 70.0,
        popularity_mode_by_kind: PopularityModes {
            anime: 2000.0,
            manga: 400.0,
            novel: 400.0,
        },
        maximum_popularity_mode: 2000.0,
    };
    assert_eq!(collect_media_score_modes(&pool), expected);
    assert_eq!(collect_media_score_modes(&[]), MediaScoreModes::default());
    let only_manga = [source(Some(MediaFormat::Manga), Some(55.0), Some(700.0))];
    assert!((collect_media_score_modes(&only_manga).maximum_popularity_mode - 700.0).abs() <= 0.0);
}

#[test]
fn every_format_has_its_popularity_kind_and_threshold() {
    use MediaFormat::{Manga, Movie, Music, Novel, Ona, OneShot, Ova, Special, Tv, TvShort};
    for format in [Tv, Movie, Ona, Special, TvShort, Ova] {
        assert_eq!(format_popularity_kind(Some(format)), Some(PopularityKind::Anime));
    }
    assert_eq!(format_popularity_kind(Some(Manga)), Some(PopularityKind::Manga));
    assert_eq!(format_popularity_kind(Some(OneShot)), Some(PopularityKind::Manga));
    assert_eq!(format_popularity_kind(Some(Novel)), Some(PopularityKind::Novel));
    assert_eq!(format_popularity_kind(Some(Music)), None);
    assert_eq!(format_popularity_kind(None), None);
    let modes = MediaScoreModes {
        popularity_mode_by_kind: PopularityModes {
            anime: 2000.0,
            manga: 400.0,
            novel: 300.0,
        },
        maximum_popularity_mode: 5000.0,
        ..MediaScoreModes::default()
    };
    let cases = [
        (Some(Music), 5000.0),
        (Some(Tv), 2000.0),
        (Some(OneShot), 400.0),
        (Some(Novel), 300.0),
        (None, 5000.0),
    ];
    for (format, threshold) in cases {
        assert!(
            (modes.popularity_threshold_for(format) - threshold).abs() <= 0.0,
            "{format:?}"
        );
    }
    assert_eq!(positive_finite(Some(5.0)), Some(5.0));
    for refused in [Some(0.0), Some(-1.0), Some(f64::NAN), Some(f64::INFINITY), None] {
        assert_eq!(positive_finite(refused), None, "{refused:?}");
    }
}

fn candidate(media_id: u32, predicted_score: f64, user_score: Option<f64>) -> RecommendationCandidate {
    let media_id = media_id.try_into().unwrap();
    RecommendationCandidate {
        media_id,
        predicted_score,
        adjusted_score: predicted_score,
        user_score,
    }
}

fn levels_of(candidates: &[RecommendationCandidate], user_scores: &[f64]) -> Vec<RecommendationLevel> {
    let records = assign_recommendation_levels(candidates, user_scores);
    records.iter().map(|record| record.level).collect()
}

#[test]
fn levels_follow_the_means_of_the_liked_and_of_all_media() {
    use RecommendationLevel::{AboveAllMediaMean, AboveLikedMediaMean, NotRecommended};
    let mixed = [
        candidate(1, 10.0, Some(8.0)),
        candidate(2, 6.0, Some(7.0)),
        candidate(3, 9.0, None),
        candidate(4, 5.0, None),
        candidate(6, 7.0, None),
        candidate(5, 2.0, Some(3.0)),
    ];
    let expected = [
        AboveLikedMediaMean,
        NotRecommended,
        AboveLikedMediaMean,
        NotRecommended,
        AboveAllMediaMean,
        NotRecommended,
    ];
    assert_eq!(levels_of(&mixed, &[8.0, 7.0, 3.0]), expected);
    let nothing_liked = [candidate(1, 3.0, None), candidate(2, 7.0, Some(3.0))];
    assert_eq!(
        levels_of(&nothing_liked, &[3.0, 7.0]),
        [NotRecommended, AboveAllMediaMean]
    );
    let around_the_mean = [
        candidate(1, 4.0, None),
        candidate(2, 5.0, None),
        candidate(3, 6.0, None),
    ];
    assert_eq!(
        levels_of(&around_the_mean, &[]),
        [NotRecommended, NotRecommended, AboveAllMediaMean]
    );
    assert_eq!(levels_of(&[], &[8.0]), []);
}

#[test]
fn the_error_compares_scored_titles_over_the_score_range() {
    let range = |min, max| UserScoreRange { min, max };
    let cases: [(&[f64], &[f64], f64); 5] = [
        (&[5.0, 8.0], &[5.0, 8.0], 0.0),
        (&[5.0, 10.0], &[6.0, 8.0], 15.0),
        (&[0.0, 5.0, 8.0], &[10.0, f64::NAN, 6.0], 20.0),
        (&[5.0, 8.0], &[5.0], 0.0),
        (&[10.0], &[-1000.0], 100.0),
    ];
    for (actual, predicted, percent) in cases {
        let found = calculate_nmae_percent(actual, predicted, range(0.0, 10.0)).unwrap();
        assert!((found - percent).abs() < 1e-9, "{actual:?} {predicted:?}: {found}");
    }
    let empty: [(&[f64], &[f64], UserScoreRange); 5] = [
        (&[], &[], range(0.0, 10.0)),
        (&[0.0, 0.0], &[1.0, 5.0], range(0.0, 10.0)),
        (&[8.0], &[5.0], range(5.0, 5.0)),
        (&[8.0], &[5.0], range(8.0, 5.0)),
        (&[8.0], &[5.0], range(f64::NAN, 10.0)),
    ];
    for (actual, predicted, user_range) in empty {
        assert_eq!(
            calculate_nmae_percent(actual, predicted, user_range),
            None,
            "{actual:?} {predicted:?}"
        );
    }
}

#[test]
fn bins_are_worded_with_as_few_decimals_as_tell_the_cuts_apart() {
    let cases: [(&[f64], u8, &[&str]); 7] = [
        (&[12.0, 24.0], 0, &["Under 12", "12 - 24", "24 or more"]),
        (&[12.0, 24.5], 1, &["Under 12.0", "12.0 - 24.5", "24.5 or more"]),
        (&[12.0, 12.4], 0, &["Under 12.0", "12.0 - 12.4", "12.4 or more"]),
        (
            &[0.33333, 0.33334],
            0,
            &["Under 0.3333", "0.3333 - 0.3333", "0.3333 or more"],
        ),
        (&[], 0, &["Any value"]),
        // Exact halves round up as the web does.
        (&[12.5], 0, &["Under 13", "13 or more"]),
        (&[0.125], 2, &["Under 0.13", "0.13 or more"]),
    ];
    for (cuts, decimal_places, labels) in cases {
        assert_eq!(number_range_labels(cuts, decimal_places), labels, "{cuts:?}");
    }
}
