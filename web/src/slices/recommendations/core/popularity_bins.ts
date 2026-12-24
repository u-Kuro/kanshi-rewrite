import { number_at } from './number_access';
import { KERNEL_BIN_COUNT, LAST_KERNEL_BIN_INDEX, RANK_SLOT_MIDDLE } from './popularity_bins_constants';

/** The sort key of a popularity value: the most popular first, an unknown (NaN) popularity last. */
function popularity_sort_key(popularity: number): number {
  return Number.isNaN(popularity) ? Number.POSITIVE_INFINITY : -popularity;
}

/** The difference of two sort keys, where two equal infinite keys (a NaN difference) count as equal. */
function compare_sort_keys(first_key: number, second_key: number): number {
  const difference = first_key - second_key;
  return Number.isNaN(difference) ? 0 : difference;
}

/** The kernel bin of a rank among the titles of one media type. */
function bin_of_rank(rank: number, title_count: number): number {
  return Math.min(Math.floor(((rank + RANK_SLOT_MIDDLE) / title_count) * KERNEL_BIN_COUNT), LAST_KERNEL_BIN_INDEX);
}

/** Each title's bin of popularity position inside its media type: 0 = the most popular, unknown popularity last (old popularityBins). A row in no media type keeps bin 0. */
export function popularity_bins(rows_by_media_type: readonly (readonly number[])[], popularity: Float64Array): Int32Array {
  const bins = new Int32Array(popularity.length);
  const sort_keys = popularity.map(popularity_sort_key);
  for (const media_type_rows of rows_by_media_type) {
    const rows_by_popularity = [...media_type_rows].sort((first_row, second_row) =>
      compare_sort_keys(number_at(sort_keys, first_row), number_at(sort_keys, second_row)),
    );
    rows_by_popularity.forEach((row, rank) => {
      bins[row] = bin_of_rank(rank, media_type_rows.length);
    });
  }
  return bins;
}
