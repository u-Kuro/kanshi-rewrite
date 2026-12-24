//! A Gaussian kernel density on an even grid with the bandwidth of Scott's rule, as `gaussian_kde.ts`.
use std::f64::consts::TAU;

use super::numeric_array_math::{
    count_as_number, evenly_spaced_values, mean_of, pairwise_sum_of, squared_deviations_of,
};
use super::polyexp_density::BANDWIDTH_EXPONENT;

pub(super) const GRID_POINT_COUNT: usize = 1004;
const BLOCK_SIZE: usize = 32;
const GRID_MARGIN: f64 = 0.001;
/// Within this many bandwidths a block is filled by multiplying from its first term.
const RECURRENCE_LIMIT: f64 = 35.0;
/// Beyond this many bandwidths a kernel is zero in an `f64`.
const UNDERFLOW_LIMIT: f64 = 39.0;

/// The values have a spread too small or too large to estimate a density.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnusableSpread;

pub struct KernelDensity {
    pub grid_points: Vec<f64>,
    pub density_values: Vec<f64>,
}

struct KernelSetup {
    grid_points: Vec<f64>,
    bandwidth: f64,
    normaliser: f64,
    step_in_bandwidths: f64,
    step_decay: f64,
}

impl KernelSetup {
    fn distance(&self, grid_index: usize, sample_value: f64) -> f64 {
        (self.grid_points[grid_index] - sample_value) / self.bandwidth
    }

    fn add_sample_to_block(&self, density_values: &mut [f64], sample_value: f64, block_start: usize) {
        let block_end = GRID_POINT_COUNT.min(block_start + BLOCK_SIZE);
        let first_distance = self.distance(block_start, sample_value);
        let last_distance = self.distance(block_end - 1, sample_value);
        if first_distance.abs() < RECURRENCE_LIMIT && last_distance.abs() < RECURRENCE_LIMIT {
            let half_step = 0.5 * self.step_in_bandwidths;
            let mut term = gaussian_kernel(first_distance);
            let mut term_ratio = (-self.step_in_bandwidths * (first_distance + half_step)).exp();
            for density_value in &mut density_values[block_start..block_end] {
                *density_value += term * self.normaliser;
                term *= term_ratio;
                term_ratio *= self.step_decay;
            }
        } else if first_distance < UNDERFLOW_LIMIT && last_distance > -UNDERFLOW_LIMIT {
            for (grid_index, density_value) in (block_start..).zip(&mut density_values[block_start..block_end]) {
                *density_value += gaussian_kernel(self.distance(grid_index, sample_value)) * self.normaliser;
            }
        }
    }
}

fn gaussian_kernel(distance: f64) -> f64 {
    (-0.5 * distance * distance).exp()
}

fn scott_bandwidth(sample_values: &[f64]) -> Result<f64, UnusableSpread> {
    let sample_count = count_as_number(sample_values.len());
    let squared_deviations = squared_deviations_of(sample_values, mean_of(sample_values));
    let variance = pairwise_sum_of(&squared_deviations) / (sample_count - 1.0);
    if variance.is_nan() || variance <= 0.0 {
        return Err(UnusableSpread);
    }
    Ok(variance.sqrt() * sample_count.powf(-BANDWIDTH_EXPONENT))
}

/// # Errors
/// Fewer than two different values.
pub fn gaussian_kde(sample_values: &[f64]) -> Result<KernelDensity, UnusableSpread> {
    let bandwidth = scott_bandwidth(sample_values)?;
    let minimum = sample_values.iter().copied().fold(f64::INFINITY, f64::min);
    let maximum = sample_values.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let grid_points = evenly_spaced_values(minimum - GRID_MARGIN, maximum + GRID_MARGIN, GRID_POINT_COUNT);
    let grid_span = grid_points[GRID_POINT_COUNT - 1] - grid_points[0];
    let step_in_bandwidths = grid_span / count_as_number(GRID_POINT_COUNT - 1) / bandwidth;
    let setup = KernelSetup {
        grid_points,
        bandwidth,
        normaliser: 1.0 / (TAU.sqrt() * bandwidth * count_as_number(sample_values.len())),
        step_in_bandwidths,
        step_decay: (-step_in_bandwidths * step_in_bandwidths).exp(),
    };
    let mut density_values = vec![0.0; GRID_POINT_COUNT];
    for &sample_value in sample_values {
        for block_start in (0..GRID_POINT_COUNT).step_by(BLOCK_SIZE) {
            setup.add_sample_to_block(&mut density_values, sample_value, block_start);
        }
    }
    Ok(KernelDensity {
        grid_points: setup.grid_points,
        density_values,
    })
}
