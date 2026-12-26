import { describe, expect, test } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { AFFINITY_KINDS } from '../../recommendations';
import type { affinity_ranking_record } from '../../recommendations';
import { list_affinity_bars, list_ranked_groups } from './affinity_view';

const SHORT_BIN_LABEL = '(-\u221E, 50)';
const LONG_BIN_LABEL = '[50, +\u221E)';
const SHORT_BIN_VALUE = 0.8;
const LONG_BIN_VALUE = -0.4;
const HALF_BAR_SHARE = 0.5;

function empty_ranking_of(group_name: string) {
  return { group_name, entries: [] };
}

const RANKINGS: affinity_ranking_record = [
  empty_ranking_of(MEDIA_FIELD_NAMES.season_year),
  {
    group_name: MEDIA_FIELD_NAMES.episodes,
    entries: [
      { item_key: SHORT_BIN_LABEL, affinity_value: SHORT_BIN_VALUE, kind: AFFINITY_KINDS.favorite, contributes: true },
      { item_key: LONG_BIN_LABEL, affinity_value: LONG_BIN_VALUE, kind: AFFINITY_KINDS.disliked, contributes: true },
    ],
  },
  empty_ranking_of(MEDIA_FIELD_NAMES.genres),
];

describe('the number groups of the affinity view', () => {
  test('are offered after the item groups, in column order', () => {
    expect(list_ranked_groups(RANKINGS)).toEqual([MEDIA_FIELD_NAMES.genres, MEDIA_FIELD_NAMES.episodes, MEDIA_FIELD_NAMES.season_year]);
  });

  test('name every bar by its range label, the strongest first, and measure each length against the strongest', () => {
    const range_bars = list_affinity_bars(RANKINGS, MEDIA_FIELD_NAMES.episodes, new Set([AFFINITY_KINDS.favorite, AFFINITY_KINDS.disliked]));
    expect(range_bars.map((range_bar) => range_bar.item_name)).toEqual([SHORT_BIN_LABEL, LONG_BIN_LABEL]);
    expect(range_bars.map((range_bar) => (range_bar.contributes ? range_bar.bar_share : null))).toEqual([1, HALF_BAR_SHARE]);
  });
});
