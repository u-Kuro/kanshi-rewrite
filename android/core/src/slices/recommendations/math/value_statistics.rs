//! Statistics over lists of values (`stat_combination.ts`, `rank_minimum.ts`, `distinct_value_counts.ts`).
use std::cmp::Ordering;

use super::numeric_array_math::count_as_u32;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CombinationStatistic {
    Mean,
    Minimum,
    Maximum,
}

impl CombinationStatistic {
    /// The value of this statistic among values in the order of `COMBINATION_STATISTICS`.
    #[must_use]
    pub const fn value_in(self, statistics: &[f64; 3]) -> f64 {
        let [mean, minimum, maximum] = *statistics;
        match self {
            Self::Mean => mean,
            Self::Minimum => minimum,
            Self::Maximum => maximum,
        }
    }

    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Mean => "mean",
            Self::Minimum => "min",
            Self::Maximum => "max",
        }
    }
}

/// The ways a group of affinities is combined, in column order.
pub const COMBINATION_STATISTICS: [CombinationStatistic; 3] = [
    CombinationStatistic::Mean,
    CombinationStatistic::Minimum,
    CombinationStatistic::Maximum,
];

/// The mean, minimum or maximum of the values that are numbers; NaN when none is.
#[must_use]
pub fn combine_values(values: impl IntoIterator<Item = f64>, statistic: CombinationStatistic) -> f64 {
    let mut total = 0.0;
    let mut counted_values = 0_u32;
    let mut smallest = f64::NAN;
    let mut largest = f64::NAN;
    for value in values.into_iter().filter(|value| !value.is_nan()) {
        total += value;
        counted_values += 1;
        smallest = smallest.min(value);
        largest = largest.max(value);
    }
    match statistic {
        CombinationStatistic::Minimum => smallest,
        CombinationStatistic::Maximum => largest,
        CombinationStatistic::Mean if counted_values == 0 => f64::NAN,
        CombinationStatistic::Mean => total / f64::from(counted_values),
    }
}

fn ascending_copy_of(values: &[f64]) -> Vec<f64> {
    let mut ascending_values = values.to_vec();
    ascending_values.sort_by(f64::total_cmp);
    ascending_values
}

/// 1 plus the number of smaller values, so tied values share their lowest rank. The values are finite.
#[must_use]
pub fn rank_minimum(values: &[f64]) -> Vec<u32> {
    let ascending_values = ascending_copy_of(values);
    values
        .iter()
        .map(|value| count_as_u32(ascending_values.partition_point(|other| other < value) + 1))
        .collect()
}

/// The distinct values in ascending order and how many times each one occurs, in the same order.
#[derive(Debug)]
pub struct DistinctValueCounts {
    pub values: Vec<f64>,
    pub counts: Vec<u32>,
}

/// # Panics
/// There is no value, or one is not a number.
#[must_use]
pub fn distinct_value_counts(values: &[f64]) -> DistinctValueCounts {
    assert!(!values.is_empty(), "values to count must contain at least one item");
    assert!(
        !values.iter().any(|value| value.is_nan()),
        "values to count must not contain NaN"
    );
    let ascending_values = ascending_copy_of(values);
    let (values, counts) = ascending_values
        .chunk_by(|left, right| left.partial_cmp(right) == Some(Ordering::Equal))
        .map(|run| (run[0], count_as_u32(run.len())))
        .unzip();
    DistinctValueCounts { values, counts }
}
