import { measure_taste } from './affinity_kind';
import { RANKING_BAND } from './affinity_ranking_constants';
import type { affinity_kind } from './affinity_kind';
import { number_at } from './number_access';
import type { content_group } from './encoder_contents';
import type { affinity_key } from './cluster_keys';

/** One ranked item of a group: its value on the score scale of the user (0 is neutral, below 0 is disliked) and the kind it falls in. */
export interface affinity_entry {
  readonly item_key: affinity_key;
  readonly affinity_value: number;
  readonly kind: affinity_kind;
  /** False when the value is not fed to the model; the views grey it. */
  readonly contributes: boolean;
}

/** The items of one group that the user has an opinion on, the strongest opinion first (the old stats list, read over the whole pool). */
export interface group_affinity_ranking {
  readonly group_name: string;
  readonly entries: readonly affinity_entry[];
}

/** What the ranking reads of a group: its name, its item codes and its item values (a content group or a number group). */
export type affinity_group_source = Pick<content_group, 'group_name' | 'entries' | 'values'>;

interface ranking_scale {
  readonly tastes: Float64Array;
  readonly liked_titles_of_item: Float64Array;
  readonly max_score: number;
}

function compare_item_keys(first_key: affinity_key, second_key: affinity_key): number {
  return Number(first_key > second_key) - Number(first_key < second_key);
}

function compare_entries(left: affinity_entry, right: affinity_entry): number {
  const magnitude_difference = Math.abs(right.affinity_value) - Math.abs(left.affinity_value);
  return magnitude_difference === 0 ? compare_item_keys(left.item_key, right.item_key) : magnitude_difference;
}

function entry_of_item(item_key: affinity_key, item_code: number, scale: ranking_scale): Omit<affinity_entry, 'contributes'> | null {
  const taste = number_at(scale.tastes, item_code);
  const has_liked_title = number_at(scale.liked_titles_of_item, item_code) > 0;
  const measured = measure_taste(taste, has_liked_title, scale.max_score);
  return measured === null ? null : { item_key, affinity_value: measured.affinity_value, kind: measured.kind };
}

/**
 * The items of a group ranked by the same value the old contents gave a title (0.5 neutral, scaled to the top score of the user), for the whole
 * pool: an item under CONTENT_MIN_VALUE is left out, the others come strongest first and equal values by key.
 */
export function rank_group_affinities(
  group: affinity_group_source,
  max_score: number,
  does_contribute: (item_key: affinity_key) => boolean = () => true,
): group_affinity_ranking {
  const scale: ranking_scale = {
    tastes: group.values.taste_of_band(RANKING_BAND),
    liked_titles_of_item: group.values.liked_titles_of_item,
    max_score,
  };
  const entries = [...group.entries.item_codes].flatMap(([item_key, item_code]) => {
    const entry = entry_of_item(item_key, item_code, scale);
    return entry === null ? [] : [{ ...entry, contributes: does_contribute(item_key) }];
  });
  return { group_name: group.group_name, entries: entries.sort(compare_entries) };
}
