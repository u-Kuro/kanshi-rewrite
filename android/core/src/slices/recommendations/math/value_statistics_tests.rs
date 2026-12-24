//! The cases of the web tests of `stat_combination`, `rank_minimum`, `distinct_value_counts` and `beta_moment_prior`.
#![expect(clippy::float_cmp, reason = "the reference values are exact")]
use super::beta_moment_prior::{MOMENT_PRIOR_SPREAD_FLOOR, beta_moment_prior};
use super::value_statistics::{
    COMBINATION_STATISTICS, CombinationStatistic, combine_values, distinct_value_counts, rank_minimum,
};

#[test]
fn combination_skips_values_that_are_not_numbers() {
    let mixed_values = [-1.0, f64::NAN, 0.0, 1.0, 1.0];
    assert_eq!(combine_values(mixed_values, CombinationStatistic::Mean), 0.25);
    assert_eq!(combine_values(mixed_values, CombinationStatistic::Minimum), -1.0);
    assert_eq!(combine_values(mixed_values, CombinationStatistic::Maximum), 1.0);
    for statistic in COMBINATION_STATISTICS {
        assert!(combine_values([f64::NAN], statistic).is_nan());
        assert!(combine_values([], statistic).is_nan());
    }
}

#[test]
fn tied_values_share_their_lowest_rank() {
    assert_eq!(rank_minimum(&[1.0, -1.0, 0.0, -1.0]), [4, 1, 3, 1]);
    assert_eq!(rank_minimum(&[0.0, 0.0, 0.0]), [1, 1, 1]);
    assert!(rank_minimum(&[]).is_empty());
}

#[test]
fn distinct_values_are_counted_in_ascending_order() {
    let found = distinct_value_counts(&[-2.5, 3.0, -2.5, f64::INFINITY, 0.1, f64::NEG_INFINITY, 3.0, 3.0]);
    assert_eq!(found.values, [f64::NEG_INFINITY, -2.5, 0.1, 3.0, f64::INFINITY]);
    assert_eq!(found.counts, [1, 2, 1, 3, 1]);
}

#[test]
fn beta_prior_matches_the_closed_form() {
    let is_close = |found: f64, expected: f64| (found - expected).abs() <= expected.abs() * 1e-9;
    for (successes, trials) in [
        (vec![0.0, 4.0], vec![4.0, 4.0]),
        (vec![0.0, 4.0, 0.0], vec![4.0, 4.0, 0.0]),
    ] {
        let prior = beta_moment_prior(&successes, &trials);
        assert!(is_close(prior.pseudo_successes, 1.0 / 6.0) && is_close(prior.pseudo_failures, 1.0 / 6.0));
    }
    // Every item at the mean rate floors the spread, which makes the prior very strong.
    let strong = beta_moment_prior(&[2.0, 2.0], &[4.0, 4.0]);
    let half_strength = 0.5 * (0.25 / MOMENT_PRIOR_SPREAD_FLOOR - 1.0);
    assert!(is_close(strong.pseudo_successes, half_strength) && is_close(strong.pseudo_failures, half_strength));
    let empty = beta_moment_prior(&[0.0, 0.0], &[0.0, 0.0]);
    assert_eq!((empty.pseudo_successes, empty.pseudo_failures), (1.0, 1.0));
}
