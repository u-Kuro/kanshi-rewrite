//! Sums, means, spacing and interpolation that round as numpy does (`numeric_array_math.ts`, `mean_or_zero.ts`).
use std::cmp::Ordering;

/// Up to this many values are added one by one (numpy's block).
const PAIRWISE_BLOCK_SIZE: usize = 128;
/// A split point is rounded down to a multiple of this (numpy keeps eight partial sums).
const PAIRWISE_SPLIT_MULTIPLE: usize = 8;

/// A count in the integer type of the recommender; counts here stay far below `u32::MAX`.
#[must_use]
pub fn count_as_u32(count: usize) -> u32 {
    u32::try_from(count).unwrap_or(u32::MAX)
}

#[must_use]
pub fn count_as_number(count: usize) -> f64 {
    f64::from(count_as_u32(count))
}

/// From the first value to the last, starting at positive zero.
fn sequential_sum_of(values: &[f64]) -> f64 {
    values.iter().fold(0.0, |total, value| total + value)
}

/// Pairwise summation as numpy does it, so the rounding of every total matches numpy.
#[must_use]
pub fn pairwise_sum_of(values: &[f64]) -> f64 {
    if values.len() <= PAIRWISE_BLOCK_SIZE {
        return sequential_sum_of(values);
    }
    let half_length = values.len() / 2;
    let (first_part, second_part) = values.split_at(half_length - half_length % PAIRWISE_SPLIT_MULTIPLE);
    pairwise_sum_of(first_part) + pairwise_sum_of(second_part)
}

/// The arithmetic mean, summed pairwise as numpy does.
#[must_use]
pub fn mean_of(values: &[f64]) -> f64 {
    pairwise_sum_of(values) / count_as_number(values.len())
}

/// The plain mean, summed from first to last; no values, or a mean that is not a number, give 0.
#[must_use]
pub fn mean_or_zero(values: &[f64]) -> f64 {
    let mean = sequential_sum_of(values) / count_as_number(values.len());
    if mean.is_nan() { 0.0 } else { mean }
}

/// Each value's squared distance from the given mean.
#[must_use]
pub fn squared_deviations_of(values: &[f64], mean: f64) -> Vec<f64> {
    values.iter().map(|value| (value - mean) * (value - mean)).collect()
}

/// `numpy.linspace` with the end point included; the last value is the end value exactly.
///
/// # Panics
/// The count is below two.
#[must_use]
pub fn evenly_spaced_values(first_value: f64, last_value: f64, value_count: usize) -> Vec<f64> {
    assert!(value_count > 1, "evenly spaced values need a count of at least two");
    let step = (last_value - first_value) / count_as_number(value_count - 1);
    let mut values: Vec<f64> = (0..value_count)
        .map(|index| count_as_number(index) * step + first_value)
        .collect();
    values[value_count - 1] = last_value;
    values
}

/// The last index whose argument is not above the query; repeated arguments give the right-most of them.
fn last_index_not_above(query_value: f64, sorted_values: &[f64]) -> usize {
    let mut lower_index = 0;
    let mut upper_index = sorted_values.len() - 1;
    while upper_index - lower_index > 1 {
        let middle_index = usize::midpoint(lower_index, upper_index);
        if sorted_values[middle_index] <= query_value {
            lower_index = middle_index;
        } else {
            upper_index = middle_index;
        }
    }
    lower_index
}

/// `numpy.interp` for one query and ascending known arguments. A query or known arguments that are not numbers give the
/// first result, as the old code did.
///
/// # Panics
/// There is no known point, or the argument and result counts differ.
#[must_use]
pub fn interpolated_value_at(query_value: f64, known_arguments: &[f64], known_results: &[f64]) -> f64 {
    assert!(
        !known_arguments.is_empty() && known_arguments.len() == known_results.len(),
        "interpolation needs at least one known point and equally many arguments and results"
    );
    let last_index = known_arguments.len() - 1;
    if query_value < known_arguments[0] {
        return known_results[0];
    }
    if query_value >= known_arguments[last_index] {
        return known_results[last_index];
    }
    let lower_index = last_index_not_above(query_value, known_arguments);
    let lower_argument = known_arguments[lower_index];
    match query_value.partial_cmp(&lower_argument) {
        Some(Ordering::Greater) => {}
        Some(Ordering::Equal) => return known_results[lower_index],
        _ => return known_results[0],
    }
    let lower_result = known_results[lower_index];
    let upper_argument = known_arguments[lower_index + 1];
    let upper_result = known_results[lower_index + 1];
    ((upper_result - lower_result) / (upper_argument - lower_argument)) * (query_value - lower_argument) + lower_result
}
