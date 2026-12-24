//! The kernel density integral transform to 0..1 and back, as `kdi_transform.ts`.
use super::numeric_array_math::{
    count_as_number, evenly_spaced_values, interpolated_value_at, mean_of, pairwise_sum_of, squared_deviations_of,
};
use super::polyexp_density::{bandwidth_scale, polyexp_density};

const QUANTILE_COUNT_LIMIT: usize = 1000;
const MINIMUM_VALUE_COUNT: usize = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TooFewValues;

struct QuantileTables {
    levels: Vec<f64>,
    quantiles: Vec<f64>,
    mirrored_levels: Vec<f64>,
    mirrored_quantiles: Vec<f64>,
}

pub struct KdiTransform {
    pub transformed: Vec<f64>,
    tables: QuantileTables,
}

impl KdiTransform {
    #[must_use]
    #[expect(clippy::float_cmp, reason = "the two ends of the unit range are exact")]
    pub fn inverse(&self, unit_value: f64) -> f64 {
        let tables = &self.tables;
        if unit_value == 0.0 {
            tables.quantiles[0]
        } else if unit_value == 1.0 {
            tables.quantiles[tables.quantiles.len() - 1]
        } else {
            interpolated_value_at(unit_value, &tables.levels, &tables.quantiles)
        }
    }
}

fn linear_quantile(sorted_values: &[f64], unit_level: f64) -> f64 {
    let last_index = sorted_values.len() - 1;
    let position = unit_level * count_as_number(last_index);
    // A level is from 0 to 1, so the position is a whole part inside the values and a fraction.
    #[expect(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let lower_index = position.floor() as usize;
    let fraction = position - position.floor();
    let lower_value = sorted_values[lower_index];
    let upper_value = sorted_values[last_index.min(lower_index + 1)];
    if fraction < 0.5 {
        lower_value + (upper_value - lower_value) * fraction
    } else {
        upper_value - (upper_value - lower_value) * (1.0 - fraction)
    }
}

/// The running area under the densities, scaled to end at 1.
fn cumulative_probabilities(points: &[f64], densities: &[f64]) -> Vec<f64> {
    let mut probabilities = vec![0.0; points.len()];
    for index in 1..points.len() {
        let width = points[index] - points[index - 1];
        let density_sum = densities[index] + densities[index - 1];
        probabilities[index] = probabilities[index - 1] + width * density_sum / 2.0;
    }
    let scale = 1.0 / probabilities[probabilities.len() - 1];
    probabilities.iter().map(|probability| probability * scale).collect()
}

fn quantile_table(values: &[f64], levels: &[f64], mut points: Vec<f64>, mut probabilities: Vec<f64>) -> Vec<f64> {
    if !probabilities.is_sorted() {
        let mut order: Vec<usize> = (0..probabilities.len()).collect();
        order.sort_by(|&first, &second| probabilities[first].total_cmp(&probabilities[second]));
        points = order.iter().map(|&index| points[index]).collect();
        probabilities = order.iter().map(|&index| probabilities[index]).collect();
    }
    let minimum = values.iter().copied().fold(f64::INFINITY, f64::min);
    let maximum = values.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let mut highest_so_far = f64::NEG_INFINITY;
    levels
        .iter()
        .map(|&level| {
            let quantile = if level < probabilities[0] {
                minimum
            } else if level > probabilities[probabilities.len() - 1] {
                maximum
            } else {
                interpolated_value_at(level, &probabilities, &points)
            };
            highest_so_far = highest_so_far.max(quantile);
            highest_so_far
        })
        .collect()
}

fn negated_reversed(numbers: &[f64]) -> Vec<f64> {
    numbers.iter().rev().map(|number| -number).collect()
}

#[expect(clippy::float_cmp, reason = "the end quantiles map to the ends exactly")]
fn unit_value(value: f64, tables: &QuantileTables) -> f64 {
    let first = tables.quantiles[0];
    let last = tables.quantiles[tables.quantiles.len() - 1];
    if value == first {
        return 0.0;
    }
    if value == last {
        return 1.0;
    }
    let forward = interpolated_value_at(value, &tables.quantiles, &tables.levels);
    let mirrored = interpolated_value_at(-value, &tables.mirrored_quantiles, &tables.mirrored_levels);
    0.5 * (forward - mirrored)
}

/// # Errors
/// Fewer than two values.
pub fn kdi_transform(values: &[f64]) -> Result<KdiTransform, TooFewValues> {
    if values.len() < MINIMUM_VALUE_COUNT {
        return Err(TooFewValues);
    }
    let mean = mean_of(values);
    let centred_values: Vec<f64> = values.iter().map(|value| value - mean).collect();
    let mut sorted_centred = centred_values.clone();
    sorted_centred.sort_by(f64::total_cmp);
    let levels = evenly_spaced_values(0.0, 1.0, QUANTILE_COUNT_LIMIT.min(values.len()));
    let grid_end = sorted_centred[sorted_centred.len() - 1];
    let mut probe_points = evenly_spaced_values(sorted_centred[0], grid_end, QUANTILE_COUNT_LIMIT);
    probe_points.extend(levels.iter().map(|&level| linear_quantile(&sorted_centred, level)));
    probe_points.sort_by(f64::total_cmp);
    let variance = pairwise_sum_of(&squared_deviations_of(values, mean)) / count_as_number(values.len());
    let densities = polyexp_density(&sorted_centred, &probe_points, variance.sqrt() * bandwidth_scale());
    let shifted_points: Vec<f64> = probe_points.iter().map(|point| point + mean).collect();
    let probabilities = cumulative_probabilities(&shifted_points, &densities);
    let quantiles = quantile_table(values, &levels, shifted_points, probabilities);
    let tables = QuantileTables {
        mirrored_levels: negated_reversed(&levels),
        mirrored_quantiles: negated_reversed(&quantiles),
        levels,
        quantiles,
    };
    let transformed = centred_values
        .iter()
        .map(|centred_value| unit_value(centred_value + mean, &tables))
        .collect();
    Ok(KdiTransform { transformed, tables })
}
