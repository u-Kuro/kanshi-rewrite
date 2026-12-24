//! Where to cut a set of values: the valleys of the density of its KDI transform, as `kdi_valley_breaks.ts`.
use std::num::NonZeroU32;

use super::density_valleys::density_valleys;
use super::gaussian_kde::gaussian_kde;
use super::kdi_transform::kdi_transform;
use super::numeric_array_math::count_as_u32;
use super::seeded_random_generator::SeededRandomGenerator;

const DEFAULT_MAXIMUM_FIT_COUNT: NonZeroU32 = NonZeroU32::new(100_000).unwrap();

/// Whether random noise below half a step spreads the values before the fit.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Jitter {
    /// Only when every value is a whole number.
    #[default]
    WholeNumbers,
    Never,
}

#[derive(Debug, Clone, Copy)]
pub struct ValleyBreakOptions {
    pub maximum_fit_count: NonZeroU32,
    pub seed: u64,
    pub jitter: Jitter,
}

impl Default for ValleyBreakOptions {
    fn default() -> Self {
        Self {
            maximum_fit_count: DEFAULT_MAXIMUM_FIT_COUNT,
            seed: 0,
            jitter: Jitter::default(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ValleyBreakError {
    NoValues,
    ValueNotFinite,
    /// The density of the values cannot be estimated.
    UnusableSpread,
}

/// Keeps one cut per gap between two neighbouring distinct values.
fn one_cut_per_gap(cuts: Vec<f64>, sorted_unique_values: &[f64]) -> Vec<f64> {
    let mut previous_gap = None;
    cuts.into_iter()
        .filter(|&cut| {
            let gap = sorted_unique_values.partition_point(|&value| value < cut);
            let is_kept = previous_gap != Some(gap) && gap > 0 && gap < sorted_unique_values.len();
            previous_gap = Some(gap);
            is_kept
        })
        .collect()
}

fn fit_values(values: &[f64], options: ValleyBreakOptions) -> (Vec<f64>, SeededRandomGenerator) {
    let mut generator = SeededRandomGenerator::new(options.seed);
    let value_count = count_as_u32(values.len());
    let sampled = if value_count > options.maximum_fit_count.get() {
        let chosen = generator.choice(value_count, options.maximum_fit_count.get());
        chosen.into_iter().map(|index| values[index as usize]).collect()
    } else {
        values.to_vec()
    };
    (sampled, generator)
}

/// The cuts in ascending order; none when the fitted values are all equal.
///
/// # Errors
/// There are no values, one is not finite, or their density cannot be estimated.
pub fn kdi_valley_breaks(values: &[f64], options: ValleyBreakOptions) -> Result<Vec<f64>, ValleyBreakError> {
    if values.is_empty() {
        return Err(ValleyBreakError::NoValues);
    }
    if !values.iter().all(|value| value.is_finite()) {
        return Err(ValleyBreakError::ValueNotFinite);
    }
    let (mut sampled, mut generator) = fit_values(values, options);
    if sampled.iter().all(|value| value.total_cmp(&sampled[0]).is_eq()) {
        return Ok(Vec::new());
    }
    let is_whole = sampled.iter().all(|value| value.fract().abs() <= 0.0);
    if options.jitter == Jitter::WholeNumbers && is_whole {
        for value in &mut sampled {
            *value += -0.5 + generator.random();
        }
    }
    let transform = kdi_transform(&sampled).map_err(|_| ValleyBreakError::UnusableSpread)?;
    let density = gaussian_kde(&transform.transformed).map_err(|_| ValleyBreakError::UnusableSpread)?;
    let mut cuts: Vec<f64> = density_valleys(&density.density_values)
        .into_iter()
        .map(|index| transform.inverse(density.grid_points[index]))
        .collect();
    cuts.sort_by(f64::total_cmp);
    let mut sorted_unique_values = values.to_vec();
    sorted_unique_values.sort_by(f64::total_cmp);
    sorted_unique_values.dedup_by(|first, second| first.total_cmp(second).is_eq());
    Ok(one_cut_per_gap(cuts, &sorted_unique_values))
}
