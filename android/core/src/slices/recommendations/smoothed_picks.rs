//! The share of the titles of similar popularity that the list picked, as `smoothed_picks.ts`.
use super::math::numeric_array_math::count_as_number;
use super::math::popularity_bins::KERNEL_BIN_COUNT;

/// The kernel is 0.005 of the bins wide and reaches four widths to each side.
const KERNEL_WIDTH_IN_BINS: usize = KERNEL_BIN_COUNT / 200;
const KERNEL_HALF_WIDTH: usize = 4 * KERNEL_WIDTH_IN_BINS;
const KERNEL_LENGTH: usize = 2 * KERNEL_HALF_WIDTH + 1;

fn smoothing_kernel() -> [f64; KERNEL_LENGTH] {
    std::array::from_fn(|position| {
        let offset = count_as_number(position) - count_as_number(KERNEL_HALF_WIDTH);
        let widths = offset / count_as_number(KERNEL_WIDTH_IN_BINS);
        (-(widths * widths) / 2.0).exp()
    })
}

fn kernel_total_around(counts_per_bin: &[f64], kernel: &[f64; KERNEL_LENGTH], center_bin: usize) -> f64 {
    let first_bin = center_bin.saturating_sub(KERNEL_HALF_WIDTH);
    let last_bin = (center_bin + KERNEL_HALF_WIDTH).min(KERNEL_BIN_COUNT - 1);
    (first_bin..=last_bin).fold(0.0, |total, bin| {
        total + counts_per_bin[bin] * kernel[bin + KERNEL_HALF_WIDTH - center_bin]
    })
}

/// Per pool row, the pick rate the list leads to expect of its media group and popularity bin.
#[must_use]
pub fn smoothed_picks(media_rows: &[Vec<usize>], bin_of_row: &[u32], picked: &[bool]) -> Vec<f64> {
    let kernel = smoothing_kernel();
    let bin_of = |row: usize| usize::try_from(bin_of_row[row]).unwrap_or(0);
    let mut smoothed_share_of_row = vec![0.0; bin_of_row.len()];
    for group_rows in media_rows {
        let mut titles_per_bin = vec![0.0; KERNEL_BIN_COUNT];
        let mut picks_per_bin = vec![0.0; KERNEL_BIN_COUNT];
        for &row in group_rows {
            titles_per_bin[bin_of(row)] += 1.0;
            picks_per_bin[bin_of(row)] += f64::from(u8::from(picked[row]));
        }
        // Only bins that hold a title are ever read, and the own bin of a row holds at least its title.
        for &row in group_rows {
            let bin = bin_of(row);
            smoothed_share_of_row[row] =
                kernel_total_around(&picks_per_bin, &kernel, bin) / kernel_total_around(&titles_per_bin, &kernel, bin);
        }
    }
    smoothed_share_of_row
}
