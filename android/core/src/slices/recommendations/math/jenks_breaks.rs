//! Where to cut a set of values by how often each one occurs, as `jenks_breaks.ts`.
use std::collections::BTreeMap;

use super::contiguous_levels::make_levels_contiguous;
use super::jenks_count_levels::jenks_count_levels;
use super::value_statistics::distinct_value_counts;

pub const JENKS_DEFAULT_TARGET: f64 = 0.98;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JenksError {
    /// The target must be above 0 and at most 1.
    TargetOutOfRange,
    NoValues,
    ValueNotFinite,
}

/// The level of every value's count among all the counts.
fn frequency_levels_of(counts: &[u32], target: f64) -> Vec<u32> {
    let mut weight_of_count = BTreeMap::<u32, u32>::new();
    for &count in counts {
        *weight_of_count.entry(count).or_default() += 1;
    }
    let (distinct_counts, count_weights): (Vec<u32>, Vec<u32>) = weight_of_count.into_iter().unzip();
    let distinct_levels = jenks_count_levels(&distinct_counts, &count_weights, target);
    counts
        .iter()
        .map(|&count| distinct_levels[distinct_counts.partition_point(|&other| other < count)])
        .collect()
}

/// One cut wherever the level changes, at or above the lower value and below the upper one.
fn boundaries_between_levels(ascending_values: &[f64], levels: &[u32]) -> Vec<f64> {
    ascending_values
        .windows(2)
        .zip(levels.windows(2))
        .filter(|(_, level_pair)| level_pair[0] != level_pair[1])
        .map(|(value_pair, _)| {
            let (lower_value, upper_value) = (value_pair[0], value_pair[1]);
            f64::midpoint(lower_value, upper_value).clamp(lower_value, upper_value.next_down())
        })
        .collect()
}

/// # Errors
/// The target is out of range, or there are no values, or one is not finite.
pub fn contiguous_log_count_jenks_breaks(values: &[f64], target: f64) -> Result<Vec<f64>, JenksError> {
    if !(target > 0.0 && target <= 1.0) {
        return Err(JenksError::TargetOutOfRange);
    }
    if values.is_empty() {
        return Err(JenksError::NoValues);
    }
    if !values.iter().all(|value| value.is_finite()) {
        return Err(JenksError::ValueNotFinite);
    }
    let distinct = distinct_value_counts(values);
    let levels = make_levels_contiguous(&distinct.counts, frequency_levels_of(&distinct.counts, target));
    Ok(boundaries_between_levels(&distinct.values, &levels))
}
