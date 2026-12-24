import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import type { affinity_key } from './cluster_keys';
import type { feature_row } from './feature_row';
import type { pair_selection } from './item_values';
import type { pair_entries } from './pair_entries';
import { number_at } from './number_access';

/** What the encoder reads of the pairs of one affinity base: the code of each item and, for the banded base, the median rank of each code. */
export type item_code_source = Pick<pair_entries, 'item_codes' | 'median_rank_of_item_code'>;

/** What the encoder reads of the values of one affinity base: per item code, its affinity in one band (item_values has it). */
export interface band_affinity_source {
  affinity_of_band(selection: pair_selection): Float64Array;
}

/** What the contents read of the values of one base: per item code, its item value in one band, and how many of its titles the list scored high. */
export interface content_value_source {
  taste_of_band(selection: pair_selection): Float64Array;
  readonly liked_titles_of_item: Float64Array;
}

const UNKNOWN_AFFINITY = Number.NaN;

/** The weights of the items of a base in a row: the tag ranks, the edge count per relation type, none for any other base whose items weigh 1 (old row.weights). */
export function weights_of_base(row: feature_row, base_name: string): readonly number[] | null {
  if (base_name === ALGORITHM_FEATURES.tags) {
    return row.tag_weights;
  }
  return base_name === ALGORITHM_FEATURES.relations ? row.relation_weights : null;
}

/** Whether the item at a position of a title is in the strong band (old isStrong): its rank is above the median rank of the item; an item without bands always is. */
export function item_is_strong(entries: item_code_source, item_code: number, ranks: readonly number[] | null, position: number): boolean {
  const medians = entries.median_rank_of_item_code;
  return medians === null || ranks === null || number_at(ranks, position) > number_at(medians, item_code);
}

/** The affinity of each item of a title in one base, in the band of the item; an item the pool never saw has none (old itemValues). */
export function item_affinities(
  entries: item_code_source,
  values: band_affinity_source,
  keys: readonly affinity_key[],
  ranks: readonly number[] | null,
): readonly number[] {
  return keys.map((key, position) => {
    const item_code = entries.item_codes.get(key);
    if (item_code === undefined) {
      return UNKNOWN_AFFINITY;
    }
    return number_at(values.affinity_of_band(item_is_strong(entries, item_code, ranks, position)), item_code);
  });
}
