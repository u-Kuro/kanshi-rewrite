//! The cases of `user_score_range.test.ts` and `score_range_remap.test.ts`.
use super::score_range::{SCORE_FLOOR, infer_automatic_user_score_range, remap_scores_to_score_range};

#[test]
fn score_range_follows_the_scale_of_the_highest_score() {
    let range_of = |scores: &[f64]| {
        let range = infer_automatic_user_score_range(scores);
        (range.min, range.max)
    };
    assert_eq!(range_of(&[]), (0.1, 10.0));
    assert_eq!(range_of(&[0.0, -5.0, f64::NAN, f64::INFINITY]), (0.1, 10.0));
    assert_eq!(range_of(&[8.0, 8.0, 8.0]), (0.1, 10.0));
    assert_eq!(range_of(&[0.05, 8.0]), (0.05, 10.0));
    let scales = [
        (3.0, 3.0),
        (3.5, 5.0),
        (5.0, 5.0),
        (5.5, 10.0),
        (10.0, 10.0),
        (10.5, 100.0),
        (250.0, 100.0),
    ];
    for (highest, maximum) in scales {
        assert_eq!(range_of(&[highest]), (0.1, maximum), "highest {highest}");
    }
}

#[test]
fn scores_are_moved_into_the_range_as_a_whole() {
    let cases = [
        ([2.0, 5.0, 8.0], [2.0, 5.0, 8.0]),
        ([-3.0, 1.0, 4.0], [0.0, 4.0, 7.0]),
        ([8.0, 11.0, 14.0], [4.0, 7.0, 10.0]),
        ([0.0, 50.0, 100.0], [0.0, 5.0, 10.0]),
        ([f64::NAN, 2.0, 5.0], [SCORE_FLOOR, 2.0, 5.0]),
        ([f64::INFINITY, f64::NEG_INFINITY, 4.0], [10.0, SCORE_FLOOR, 4.0]),
        ([f64::NAN; 3], [SCORE_FLOOR; 3]),
    ];
    for (scores, expected) in cases {
        let remapped = remap_scores_to_score_range(&scores, 10.0);
        for (found, wanted) in remapped.iter().zip(expected) {
            assert!((found - wanted).abs() < 1e-10, "{scores:?} gave {remapped:?}");
        }
    }
    assert_eq!(remap_scores_to_score_range(&[10.0, 11.0, 20.0], 0.0), [0.0, 0.0, 0.0]);
}
