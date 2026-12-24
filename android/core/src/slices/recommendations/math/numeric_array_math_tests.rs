//! The cases of `numeric_array_math.test.ts`, its interpolation file and `mean_or_zero.test.ts`.
#![expect(clippy::float_cmp, reason = "the reference values are exact")]
use super::numeric_array_math::{
    evenly_spaced_values, interpolated_value_at, mean_of, mean_or_zero, pairwise_sum_of, squared_deviations_of,
};

#[test]
fn pairwise_sum_groups_the_values_like_numpy() {
    // Next to 1e16 an added 1 is lost, so each total shows how the values were grouped.
    let large_value = 1e16;
    for (value_count, surviving_ones) in [(128, 0.0), (130, 66.0), (200, 104.0)] {
        let mut values = vec![1.0; value_count];
        values[0] = large_value;
        assert_eq!(pairwise_sum_of(&values), large_value + surviving_ones);
    }
    assert_eq!(pairwise_sum_of(&[]), 0.0);
    assert_eq!(mean_of(&[1.5, 2.5, 5.0]), 3.0);
    assert_eq!(squared_deviations_of(&[1.0, 5.0], 3.0), [4.0, 4.0]);
}

#[test]
fn plain_mean_gives_zero_without_a_number() {
    assert_eq!(mean_or_zero(&[2.0, 4.0, 9.0]), 5.0);
    assert_eq!(mean_or_zero(&[]), 0.0);
    assert_eq!(mean_or_zero(&[f64::NAN, 1.0]), 0.0);
    assert_eq!(mean_or_zero(&[1.0, f64::INFINITY]), f64::INFINITY);
}

#[test]
fn evenly_spaced_values_end_exactly_on_the_last_value() {
    assert_eq!(evenly_spaced_values(0.0, 1.0, 5), [0.0, 0.25, 0.5, 0.75, 1.0]);
    assert_eq!(evenly_spaced_values(1.0, 0.0, 3), [1.0, 0.5, 0.0]);
    assert_eq!(evenly_spaced_values(0.0, 0.3, 4)[3], 0.3);
}

#[test]
fn interpolation_answers_as_numpy_does() {
    let known_x = [1.0, 2.0, 4.0];
    let known_y = [10.0, 20.0, 60.0];
    for (query, expected) in [
        (0.0, 10.0),
        (1.0, 10.0),
        (1.5, 15.0),
        (2.0, 20.0),
        (3.0, 40.0),
        (4.0, 60.0),
        (5.0, 60.0),
    ] {
        assert_eq!(
            interpolated_value_at(query, &known_x, &known_y),
            expected,
            "query {query}"
        );
    }
    let repeated_x = [1.0, 2.0, 2.0, 3.0];
    let repeated_y = [10.0, 20.0, 30.0, 40.0];
    assert_eq!(interpolated_value_at(2.0, &repeated_x, &repeated_y), 30.0);
    assert_eq!(interpolated_value_at(2.5, &repeated_x, &repeated_y), 35.0);
    assert_eq!(interpolated_value_at(0.5, &[f64::NAN; 3], &known_y), 10.0);
}
