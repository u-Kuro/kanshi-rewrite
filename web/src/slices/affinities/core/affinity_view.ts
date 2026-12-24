import type { affinity_kind, affinity_ranking_record } from '../../recommendations';
import { AFFINITY_GROUP_LABEL_KEYS } from './affinity_view_constants';
import type { affinity_group_name } from './affinity_view_constants';

/** One bar of the graph. The share is the length of the bar, 0 to 1 of the strongest opinion in the whole group. */
export interface affinity_bar {
  readonly item_name: string;
  readonly affinity_value: number;
  readonly kind: affinity_kind;
  readonly bar_share: number;
}

const PICKER_GROUP_NAMES = Object.keys(AFFINITY_GROUP_LABEL_KEYS) as affinity_group_name[];

/** The groups the picker offers: those the stored ranking holds, in picker order. */
export function list_ranked_groups(rankings: Readonly<affinity_ranking_record>): readonly affinity_group_name[] {
  const stored_names = new Set(rankings.map((ranking) => ranking.group_name));
  return PICKER_GROUP_NAMES.filter((group_name) => stored_names.has(group_name));
}

/**
 * The bars of one group for the chosen kinds, in the stored order (strongest opinion first). The shares are measured before the filter, so a
 * bar keeps its length when the filter changes.
 */
export function list_affinity_bars(
  rankings: Readonly<affinity_ranking_record>,
  group_name: affinity_group_name,
  shown_kinds: ReadonlySet<affinity_kind>,
): readonly affinity_bar[] {
  const entries = rankings.find((ranking) => ranking.group_name === group_name)?.entries ?? [];
  const strongest = entries.reduce((largest, entry) => Math.max(largest, Math.abs(entry.affinity_value)), 0);
  return entries
    .filter((entry) => shown_kinds.has(entry.kind))
    .map((entry) => ({
      item_name: String(entry.item_key),
      affinity_value: entry.affinity_value,
      kind: entry.kind,
      bar_share: strongest === 0 ? 0 : Math.abs(entry.affinity_value) / strongest,
    }));
}
