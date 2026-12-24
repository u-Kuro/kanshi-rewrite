import { AFFINITY_KINDS } from './affinity_kind_constants';
import type { feature_row } from './feature_row';
import { measure_taste } from './affinity_kind';
import type { affinity_kind } from './affinity_kind';
import { item_is_strong, weights_of_base } from './encoder_items';
import type { content_value_source, item_code_source } from './encoder_items';
import { number_at } from './number_access';
import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS } from './feature_constants';
import type { categorical_column, multi_value_column } from './feature_constants';

const NO_KEYS: readonly string[] = [];

/** One group of a record that lists item values (genres, tags, studios) with the pairs and the item values of its affinity base. */
/** The features whose items are ranked: one value per title (format, source) or a list per title (genres, tags). */
export type content_base_column = categorical_column | multi_value_column;

export interface content_group {
  readonly group_name: string;
  readonly base_name: content_base_column;
  readonly entries: item_code_source;
  readonly values: content_value_source;
}

/** The listed items of one group: item key to its value on the score scale of the user. */
export type content_value_record = Readonly<Record<string, number>>;

/** The favourite, other and disliked items of a title, per group name (old contents). */
export interface row_contents {
  readonly favorite_contents: Readonly<Record<string, content_value_record>>;
  readonly other_contents: Readonly<Record<string, content_value_record>>;
  readonly disliked_contents: Readonly<Record<string, content_value_record>>;
}

type content_split = Readonly<Record<affinity_kind, Record<string, number>>>;

interface group_split {
  readonly group_name: string;
  readonly split: content_split;
}

function is_categorical_column(base_name: content_base_column): base_name is categorical_column {
  return (CATEGORICAL_COLUMNS as readonly string[]).includes(base_name);
}

/** The items a title has in one feature; a title without a value in a single-value feature has none. */
function keys_of_base(row: feature_row, base_name: content_base_column): readonly string[] {
  if (is_categorical_column(base_name)) {
    const category_value = row.categories[CATEGORICAL_COLUMNS.indexOf(base_name)] ?? null;
    return category_value === null ? NO_KEYS : [category_value];
  }
  return row.multi_values[MULTI_VALUE_COLUMNS.indexOf(base_name)] ?? NO_KEYS;
}

function split_of_group(group: content_group, row: feature_row, max_score: number): content_split {
  const split: content_split = { [AFFINITY_KINDS.favorite]: {}, [AFFINITY_KINDS.other]: {}, [AFFINITY_KINDS.disliked]: {} };
  const keys = keys_of_base(row, group.base_name);
  const ranks = weights_of_base(row, group.base_name);
  keys.forEach((key, position) => {
    const code_of_key = group.entries.item_codes.get(key);
    if (code_of_key === undefined) {
      return;
    }
    const taste = number_at(group.values.taste_of_band(item_is_strong(group.entries, code_of_key, ranks, position)), code_of_key);
    const has_liked_title = number_at(group.values.liked_titles_of_item, code_of_key) > 0;
    const item_measure = measure_taste(taste, has_liked_title, max_score);
    if (item_measure !== null) {
      split[item_measure.kind][key] = item_measure.affinity_value;
    }
  });
  return split;
}

function records_of_kind(group_splits: readonly group_split[], kind: affinity_kind): Readonly<Record<string, content_value_record>> {
  return Object.fromEntries(group_splits.map((entry) => [entry.group_name, entry.split[kind]]));
}

/**
 * The items of a title that the record lists, per group: each item with a value (0.5 neutral, scaled to the top score of the user) of at least
 * CONTENT_MIN_VALUE, read in the band of the item; an item the pool never saw is left out (old contents).
 */
export function list_row_contents(groups: readonly content_group[], row: feature_row, max_score: number): row_contents {
  const group_splits = groups.map((group): group_split => ({ group_name: group.group_name, split: split_of_group(group, row, max_score) }));
  return {
    favorite_contents: records_of_kind(group_splits, AFFINITY_KINDS.favorite),
    other_contents: records_of_kind(group_splits, AFFINITY_KINDS.other),
    disliked_contents: records_of_kind(group_splits, AFFINITY_KINDS.disliked),
  };
}
