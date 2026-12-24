//! The popularity rank of every title within its media type, on a fixed number of bins, as `popularity_bins.ts`.
use super::numeric_array_math::count_as_u32;

pub const KERNEL_BIN_COUNT: usize = 1000;

/// An unknown popularity ranks after every known one.
fn popularity_sort_key(popularity: f64) -> f64 {
    if popularity.is_nan() {
        f64::INFINITY
    } else {
        -popularity
    }
}

/// The bin under the middle of the rank's slot, in whole numbers: below `KERNEL_BIN_COUNT` for every rank.
fn bin_of_rank(rank: usize, title_count: usize) -> u32 {
    count_as_u32((2 * rank + 1) * (KERNEL_BIN_COUNT / 2) / title_count)
}

/// A row in no media type keeps bin 0; equal popularity keeps the listed order.
#[must_use]
pub fn popularity_bins(rows_by_media_type: &[Vec<usize>], popularity: &[f64]) -> Vec<u32> {
    let mut bins = vec![0; popularity.len()];
    for media_type_rows in rows_by_media_type {
        let mut rows_by_popularity = media_type_rows.clone();
        rows_by_popularity.sort_by(|&first_row, &second_row| {
            popularity_sort_key(popularity[first_row]).total_cmp(&popularity_sort_key(popularity[second_row]))
        });
        for (rank, row) in rows_by_popularity.into_iter().enumerate() {
            bins[row] = bin_of_rank(rank, media_type_rows.len());
        }
    }
    bins
}
