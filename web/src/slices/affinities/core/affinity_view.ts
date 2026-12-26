import { MEDIA_FIELD_NAMES } from '../../../kernel';
import type { affinity_kind, affinity_ranking_record } from '../../recommendations';
import { AFFINITY_GROUP_LABEL_KEYS, FILTER_AFFINITY_KINDS } from './affinity_view_constants';
import type { affinity_group_name } from './affinity_view_constants';

const TAG_GROUP_NAME: affinity_group_name = MEDIA_FIELD_NAMES.tags;

/** One bar of the graph. The share is the length of the bar, 0 to 1 of the strongest opinion in the whole group. */
interface fed_affinity_bar {
  readonly item_name: string;
  readonly contributes: true;
  readonly affinity_value: number;
  readonly kind: affinity_kind;
  readonly bar_share: number;
}

/** A value the model is not fed: it shows no colour, value or bar, only its tag rank when the view is of one title. */
interface unfed_affinity_bar {
  readonly item_name: string;
  readonly contributes: false;
  readonly tag_rank: number | null;
}

export type affinity_bar = fed_affinity_bar | unfed_affinity_bar;

const PICKER_GROUP_NAMES = Object.keys(AFFINITY_GROUP_LABEL_KEYS) as affinity_group_name[];

/** The groups the picker offers: those the stored ranking holds, in picker order. */
export function list_ranked_groups(rankings: Readonly<affinity_ranking_record>): readonly affinity_group_name[] {
  const stored_names = new Set(rankings.map((ranking) => ranking.group_name));
  return PICKER_GROUP_NAMES.filter((group_name) => stored_names.has(group_name));
}

/** Highest tag rank first; without ranks, by name. */
function compare_unfed_bars(left: unfed_affinity_bar, right: unfed_affinity_bar): number {
  const rank_difference = (right.tag_rank ?? 0) - (left.tag_rank ?? 0);
  return rank_difference === 0 ? left.item_name.localeCompare(right.item_name, undefined, { numeric: true }) : rank_difference;
}

/**
 * The bars of one group for the chosen kinds, in the stored order (strongest opinion first). The shares are measured before the filter, so a
 * bar keeps its length when the filter changes. The values the model is not fed come last, and only when every kind is shown.
 */
export function list_affinity_bars(
  rankings: Readonly<affinity_ranking_record>,
  group_name: affinity_group_name,
  shown_kinds: ReadonlySet<affinity_kind>,
  tag_ranks: ReadonlyMap<string, number> = new Map(),
): readonly affinity_bar[] {
  const entries = rankings.find((ranking) => ranking.group_name === group_name)?.entries ?? [];
  const fed_entries = entries.filter((entry) => entry.contributes);
  const strongest = fed_entries.reduce((largest, entry) => Math.max(largest, Math.abs(entry.affinity_value)), 0);
  const fed_bars = fed_entries
    .filter((entry) => shown_kinds.has(entry.kind))
    .map((entry): fed_affinity_bar => ({
      item_name: String(entry.item_key),
      contributes: true,
      affinity_value: entry.affinity_value,
      kind: entry.kind,
      bar_share: strongest === 0 ? 0 : Math.abs(entry.affinity_value) / strongest,
    }));
  if (!FILTER_AFFINITY_KINDS.every((kind) => shown_kinds.has(kind))) {
    return fed_bars;
  }
  const unfed_bars = entries
    .filter((entry) => !entry.contributes)
    .map((entry): unfed_affinity_bar => {
      const item_name = String(entry.item_key);
      return { item_name, contributes: false, tag_rank: group_name === TAG_GROUP_NAME ? (tag_ranks.get(item_name) ?? null) : null };
    });
  return [...fed_bars, ...unfed_bars.sort(compare_unfed_bars)];
}
