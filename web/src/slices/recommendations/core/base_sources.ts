import type { encoder_layout } from './encoder_layout';
import { MISSING_CONTENT_BASE_MESSAGE } from './feature_encoder_fit_constants';
import type { item_values } from './item_values';
import type { pair_entries } from './pair_entries';

/** The pairs and the item values of one affinity base. */
export interface base_source {
  readonly entries: pair_entries;
  readonly values: item_values;
}

/** The per-base lists of a fitted encoder, in layout order: where the pairs and the item values of a base are read. */
export interface base_lookup {
  readonly layout: encoder_layout;
  readonly entries_per_base: readonly pair_entries[];
  readonly values_per_base: readonly item_values[];
}

/** The pairs and the item values of the affinity base of a name. */
export function base_source_of(base_name: string, lookup: base_lookup): base_source {
  const base_position = lookup.layout.bases.indexOf(base_name);
  const entries = lookup.entries_per_base[base_position];
  const values = lookup.values_per_base[base_position];
  if (entries === undefined || values === undefined) {
    throw new Error(MISSING_CONTENT_BASE_MESSAGE);
  }
  return { entries, values };
}
