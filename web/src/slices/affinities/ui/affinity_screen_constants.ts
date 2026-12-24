import { AFFINITY_KINDS } from '../../recommendations';
import type { affinity_kind } from '../../recommendations';

export const AFFINITY_SCREEN_CLASS_NAMES = {
  screen: 'affinity_screen',
  graph: 'affinity_graph',
  bar: 'affinity_bar',
  bar_name: 'affinity_bar_name',
  bar_value: 'affinity_bar_value',
  bar_track: 'affinity_bar_track',
  bar_fill: 'affinity_bar_fill',
  empty: 'affinity_empty',
} as const;

export const AFFINITY_BAR_KIND_CLASS_NAMES = {
  [AFFINITY_KINDS.favorite]: 'affinity_bar_liked',
  [AFFINITY_KINDS.disliked]: 'affinity_bar_disliked',
  [AFFINITY_KINDS.other]: 'affinity_bar_other',
} as const satisfies Readonly<Record<affinity_kind, string>>;

export const PERCENT_PER_BAR_SHARE = 100;
