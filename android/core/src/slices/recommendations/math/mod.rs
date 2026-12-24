//! The numbers of the recommender: pure functions that give the same results as the web `recommendations/core`.
pub mod beta_moment_prior;
pub mod cluster_keys;
pub mod contiguous_levels;
pub mod density_valleys;
pub mod gaussian_kde;
pub mod jenks_breaks;
pub mod jenks_count_levels;
pub mod kdi_transform;
pub mod kdi_valley_breaks;
pub mod nmae_percent;
pub mod numeric_array_math;
pub mod polyexp_density;
pub mod popularity_bins;
pub mod score_range;
pub mod seeded_random_generator;
pub mod value_statistics;

#[cfg(test)]
mod density_tests;
#[cfg(test)]
mod level_tests;
#[cfg(test)]
mod numeric_array_math_tests;
#[cfg(test)]
mod score_range_tests;
#[cfg(test)]
mod seeded_random_generator_tests;
#[cfg(test)]
mod value_statistics_tests;

/// A number so small that the code treats it as nothing: the floor of a divisor.
pub const NEGLIGIBLE_NUMBER: f64 = 1e-9;
