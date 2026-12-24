import { number_at } from './number_access';
import type { pool_statistics } from './pool_statistics';
import { KERNEL_BIN_COUNT, LAST_KERNEL_BIN_INDEX } from './popularity_bins_constants';
import { SMOOTHING_KERNEL, SMOOTHING_KERNEL_HALF_WIDTH } from './smoothed_picks_constants';

/** What the smoothing needs of the pool: its size, the rows of each media group and the popularity bin of every row. */
export type smoothing_layout = Pick<pool_statistics, 'size' | 'media_rows' | 'bin_of_row'>;

/** The kernel weighted total of a per bin count around one bin. */
function kernel_total_around(counts_per_bin: Float64Array, center_bin: number): number {
  const last_bin = Math.min(center_bin + SMOOTHING_KERNEL_HALF_WIDTH, LAST_KERNEL_BIN_INDEX);
  let total = 0;
  for (let bin = Math.max(center_bin - SMOOTHING_KERNEL_HALF_WIDTH, 0); bin <= last_bin; bin += 1) {
    total += number_at(counts_per_bin, bin) * number_at(SMOOTHING_KERNEL, bin - center_bin + SMOOTHING_KERNEL_HALF_WIDTH);
  }
  return total;
}

/**
 * Per pool row, the share of the titles of similar popularity (same media group, bins smoothed by the kernel) that the list picked: the
 * pick rate the list leads to expect for that row (old smoothedPicks). Only bins that hold a title are smoothed; the old fallback to the
 * group mean covered empty bins, which no row ever reads, because the own bin of a row always adds at least its own title.
 */
export function smoothed_picks(layout: smoothing_layout, picked: Uint8Array): Float64Array {
  const smoothed_share_of_row = new Float64Array(layout.size);
  for (const group_rows of layout.media_rows) {
    const bins_of_group = group_rows.map((row) => number_at(layout.bin_of_row, row));
    const titles_per_bin = new Float64Array(KERNEL_BIN_COUNT);
    const picks_per_bin = new Float64Array(KERNEL_BIN_COUNT);
    bins_of_group.forEach((bin, position) => {
      titles_per_bin[bin] = number_at(titles_per_bin, bin) + 1;
      picks_per_bin[bin] = number_at(picks_per_bin, bin) + number_at(picked, number_at(group_rows, position));
    });
    const share_per_bin = new Float64Array(KERNEL_BIN_COUNT);
    titles_per_bin.forEach((title_count, bin) => {
      if (title_count > 0) {
        share_per_bin[bin] = kernel_total_around(picks_per_bin, bin) / kernel_total_around(titles_per_bin, bin);
      }
    });
    bins_of_group.forEach((bin, position) => {
      smoothed_share_of_row[number_at(group_rows, position)] = number_at(share_per_bin, bin);
    });
  }
  return smoothed_share_of_row;
}
