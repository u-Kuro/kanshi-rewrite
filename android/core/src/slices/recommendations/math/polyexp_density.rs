//! A kernel density with a polynomial-exponential kernel, summed in one pass from each side, as `polyexp_density.ts`
//! and `polyexp_kernel.ts`.
use std::f64::consts::PI;

const TERM_COUNT: usize = 5;
const FACTORIAL_COUNT: usize = TERM_COUNT + TERM_COUNT - 1;
const BETA_DIVISOR: f64 = 10.0;
pub(super) const DENSITY_FLOOR: f64 = 1e-300;
pub(super) const BANDWIDTH_EXPONENT: f64 = 1.0 / 5.0;

type Terms = [f64; TERM_COUNT];

pub(super) const FACTORIALS: [f64; FACTORIAL_COUNT] = factorials();
pub(super) const BETAS: Terms = betas();
/// `[order][lower_degree]`: the beta of the order times the binomial coefficient.
pub(super) const COEFFICIENTS: [Terms; TERM_COUNT] = coefficients();

const fn factorials() -> [f64; FACTORIAL_COUNT] {
    let mut table = [1.0; FACTORIAL_COUNT];
    let mut number = 1.0;
    let mut index = 1;
    while index < FACTORIAL_COUNT {
        table[index] = table[index - 1] * number;
        number += 1.0;
        index += 1;
    }
    table
}

const fn betas() -> Terms {
    let mut table = [0.0; TERM_COUNT];
    let mut degree = 0;
    while degree < TERM_COUNT {
        table[degree] = 1.0 / FACTORIALS[degree] / BETA_DIVISOR;
        degree += 1;
    }
    table
}

const fn coefficients() -> [Terms; TERM_COUNT] {
    let mut table = [[0.0; TERM_COUNT]; TERM_COUNT];
    let mut order = 0;
    while order < TERM_COUNT {
        let mut lower = 0;
        while lower <= order {
            table[order][lower] = BETAS[order] * (FACTORIALS[order] / (FACTORIALS[lower] * FACTORIALS[order - lower]));
            lower += 1;
        }
        order += 1;
    }
    table
}

fn factorial_weighted_sum(values: &Terms, factorial_offset: usize) -> f64 {
    values
        .iter()
        .zip(&FACTORIALS[factorial_offset..])
        .fold(0.0, |total, (value, factorial)| total + value * factorial)
}

/// What a Gaussian bandwidth is multiplied by to smooth as much with this kernel.
pub(super) fn bandwidth_scale() -> f64 {
    let normaliser = 2.0 * factorial_weighted_sum(&BETAS, 0);
    let normalised_betas = BETAS.map(|beta| beta / normaliser);
    let mut roughness = 0.0;
    let mut left_scale = 1.0;
    for (left_degree, left_beta) in normalised_betas.iter().enumerate() {
        let mut scale = left_scale;
        for (right_degree, right_beta) in normalised_betas.iter().enumerate() {
            roughness += left_beta * right_beta / scale * FACTORIALS[left_degree + right_degree];
            scale *= 2.0;
        }
        left_scale *= 2.0;
    }
    let variance = 2.0 * factorial_weighted_sum(&normalised_betas, 2);
    (roughness / (variance * variance) * 2.0 * PI.sqrt()).powf(BANDWIDTH_EXPONENT)
}

fn consecutive_powers(base: f64) -> Terms {
    let mut power = 1.0;
    std::array::from_fn(|_| {
        let current = power;
        power *= base;
        current
    })
}

struct SideSums<'data> {
    sorted_data: &'data [f64],
    bandwidth: f64,
    left: Vec<Terms>,
    right: Vec<Terms>,
}

impl<'data> SideSums<'data> {
    fn new(sorted_data: &'data [f64], bandwidth: f64) -> Self {
        let decay = |earlier: f64, later: f64| ((earlier - later) / bandwidth).exp();
        let mut left: Vec<Terms> = Vec::with_capacity(sorted_data.len());
        for (index, &datum) in sorted_data.iter().enumerate() {
            let powers = consecutive_powers(-datum);
            let row = match left.last() {
                Some(previous) => {
                    let carried = decay(sorted_data[index - 1], datum);
                    std::array::from_fn(|term| powers[term] + carried * previous[term])
                }
                None => powers,
            };
            left.push(row);
        }
        let mut right = vec![[0.0; TERM_COUNT]; sorted_data.len()];
        for index in (0..sorted_data.len().saturating_sub(1)).rev() {
            let next_value = sorted_data[index + 1];
            let carried = decay(sorted_data[index], next_value);
            let powers = consecutive_powers(next_value);
            let next_row = right[index + 1];
            right[index] = std::array::from_fn(|term| carried * (powers[term] + next_row[term]));
        }
        Self {
            sorted_data,
            bandwidth,
            left,
            right,
        }
    }

    /// The density at `point`, whose closest datum not above it is at `nearest_index`.
    fn density_at(&self, point: f64, nearest_index: usize) -> f64 {
        let forward_decay = ((self.sorted_data[nearest_index] - point) / self.bandwidth).exp();
        let backward_decay = forward_decay.max(DENSITY_FLOOR);
        let positive_powers = consecutive_powers(point);
        let negative_powers = consecutive_powers(-point);
        let bandwidth_powers = consecutive_powers(self.bandwidth);
        let left = &self.left[nearest_index];
        let right = &self.right[nearest_index];
        let mut total = 0.0;
        for (order, order_coefficients) in COEFFICIENTS.iter().enumerate() {
            for lower in 0..=order {
                let upper = order - lower;
                let forward_part = positive_powers[upper] * left[lower] * forward_decay;
                let backward_part = negative_powers[upper] * right[lower] / backward_decay;
                total += order_coefficients[lower] * (forward_part + backward_part) / bandwidth_powers[order];
            }
        }
        let count = super::numeric_array_math::count_as_number(self.sorted_data.len());
        let density = total / (count * self.bandwidth);
        if density.is_finite() { density } else { DENSITY_FLOOR }
    }
}

/// The density of `sorted_data` at each of `sorted_points`.
#[must_use]
pub fn polyexp_density(sorted_data: &[f64], sorted_points: &[f64], bandwidth: f64) -> Vec<f64> {
    let sums = SideSums::new(sorted_data, bandwidth);
    let mut count_not_above = 0;
    sorted_points
        .iter()
        .map(|&point| {
            while count_not_above < sorted_data.len() && sorted_data[count_not_above] <= point {
                count_not_above += 1;
            }
            if count_not_above == 0 {
                DENSITY_FLOOR
            } else {
                sums.density_at(point, count_not_above - 1)
            }
        })
        .collect()
}
