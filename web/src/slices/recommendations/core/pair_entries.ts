import type { affinity_key } from './cluster_keys';
import { number_at } from './number_access';
import { mean_of } from './numeric_array_math';
import { NO_PAIR_RANKS } from './pair_entries_constants';

/** Every (title, affinity item) pair of one affinity base over the pool (old class Entries after finish()). */
export interface pair_entries {
  /** The code of each affinity item, in order of first appearance. */
  readonly item_codes: ReadonlyMap<affinity_key, number>;
  /** The row (title position) of each pair. */
  readonly row_of_pair: Int32Array;
  /** The item code of each pair. */
  readonly item_code_of_pair: Int32Array;
  /** Banded base only: the median rank of each item code. */
  readonly median_rank_of_item_code: Float64Array | null;
  /** Banded base only: per pair, 1 when its rank is above the median rank of its item, else 0. */
  readonly is_strong_pair: Uint8Array | null;
}

/** The median of ranks sorted ascending: the mean of the lower and the upper middle rank, which are one rank for an odd count (old code: the middle rank, or the mean of the two middle ranks). */
function median_of_sorted(sorted_ranks: Float64Array): number {
  const lower_middle_rank = number_at(sorted_ranks, (sorted_ranks.length - 1) >> 1);
  const upper_middle_rank = number_at(sorted_ranks, sorted_ranks.length >> 1);
  return mean_of(Float64Array.of(lower_middle_rank, upper_middle_rank));
}

/** The median rank of every item code, from the ranks of all the pairs of that item. */
function median_rank_per_item_code(item_code_of_pair: Int32Array, rank_of_pair: readonly number[], item_code_count: number): Float64Array {
  const ranks_of_item_code: number[][] = Array.from({ length: item_code_count }, () => []);
  item_code_of_pair.forEach((item_code, pair_position) => {
    ranks_of_item_code[item_code]?.push(number_at(rank_of_pair, pair_position));
  });
  return Float64Array.from(ranks_of_item_code, (item_ranks) => median_of_sorted(Float64Array.from(item_ranks).sort()));
}

/** Collects the pairs of one affinity base row by row; a banded builder also takes a rank for every pair. */
export class pair_entries_builder {
  private readonly code_of_affinity_item = new Map<affinity_key, number>();
  private readonly row_of_pair: number[] = [];
  private readonly item_code_of_pair: number[] = [];
  private readonly rank_of_pair: number[] | null;

  constructor(is_banded: boolean) {
    this.rank_of_pair = is_banded ? [] : null;
  }

  /** Adds one pair per affinity item of a row. A banded builder reads a rank for every item first, so a missing rank adds nothing. */
  add_row_pairs(row_index: number, affinity_items: readonly affinity_key[], pair_ranks: readonly number[] = NO_PAIR_RANKS): void {
    const ranks_to_add = this.rank_of_pair === null ? [] : affinity_items.map((_unused, position) => number_at(pair_ranks, position));
    for (const affinity_item of affinity_items) {
      this.row_of_pair.push(row_index);
      this.item_code_of_pair.push(this.code_of(affinity_item));
    }
    for (const rank of ranks_to_add) {
      this.rank_of_pair?.push(rank);
    }
  }

  /** The pairs added so far, with the medians and strong flags of a banded builder. The builder is not changed. */
  finish(): pair_entries {
    const item_code_of_pair = Int32Array.from(this.item_code_of_pair);
    const shared_fields = { item_codes: new Map(this.code_of_affinity_item), row_of_pair: Int32Array.from(this.row_of_pair), item_code_of_pair };
    if (this.rank_of_pair === null) {
      return { ...shared_fields, median_rank_of_item_code: null, is_strong_pair: null };
    }
    const median_rank_of_item_code = median_rank_per_item_code(item_code_of_pair, this.rank_of_pair, this.code_of_affinity_item.size);
    const is_strong_pair = Uint8Array.from(this.rank_of_pair, (pair_rank, pair_position) =>
      pair_rank > number_at(median_rank_of_item_code, number_at(item_code_of_pair, pair_position)) ? 1 : 0,
    );
    return { ...shared_fields, median_rank_of_item_code, is_strong_pair };
  }

  private code_of(affinity_item: affinity_key): number {
    const known_code = this.code_of_affinity_item.get(affinity_item);
    if (known_code !== undefined) {
      return known_code;
    }
    const new_code = this.code_of_affinity_item.size;
    this.code_of_affinity_item.set(affinity_item, new_code);
    return new_code;
  }
}
