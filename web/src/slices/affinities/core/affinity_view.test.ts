import { describe, expect, test } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { AFFINITY_KINDS } from '../../recommendations';
import type { affinity_kind, affinity_ranking_record } from '../../recommendations';
import { list_affinity_bars, list_ranked_groups } from './affinity_view';
import type { affinity_bar } from './affinity_view';
import type { affinity_group_name } from './affinity_view_constants';

const STRONGEST_VALUE = 8;
const DISLIKED_VALUE = -6;
const MILD_VALUE = 2;
const DISLIKED_SHARE = 0.75;
const MILD_SHARE = 0.25;
const LIKED_NAME = 'Mystery';
const DISLIKED_NAME = 'Sports';
const MILD_NAME_KEY = 17;

function ranked(item_key: string | number, affinity_value: number, kind: affinity_kind) {
  return { item_key, affinity_value, kind };
}

const STORED_RANKINGS: affinity_ranking_record = [
  { group_name: MEDIA_FIELD_NAMES.tags, entries: [ranked(LIKED_NAME, 0, AFFINITY_KINDS.other)] },
  {
    group_name: MEDIA_FIELD_NAMES.genres,
    entries: [
      ranked(LIKED_NAME, STRONGEST_VALUE, AFFINITY_KINDS.favorite),
      ranked(DISLIKED_NAME, DISLIKED_VALUE, AFFINITY_KINDS.disliked),
      ranked(MILD_NAME_KEY, MILD_VALUE, AFFINITY_KINDS.other),
    ],
  },
];

function bars_of(group_name: affinity_group_name, ...shown_kinds: affinity_kind[]) {
  return list_affinity_bars(STORED_RANKINGS, group_name, new Set(shown_kinds));
}

function genre_bars(...shown_kinds: affinity_kind[]) {
  return bars_of(MEDIA_FIELD_NAMES.genres, ...shown_kinds);
}

function shares_of(bars: readonly affinity_bar[]) {
  return bars.map((bar) => bar.bar_share);
}

describe('affinity view', () => {
  test('offers the stored groups in picker order', () => {
    expect(list_ranked_groups(STORED_RANKINGS)).toEqual([MEDIA_FIELD_NAMES.genres, MEDIA_FIELD_NAMES.tags]);
    expect(list_ranked_groups([])).toEqual([]);
  });

  test('keeps the stored order and names a numbered item by its number', () => {
    const bars = genre_bars(AFFINITY_KINDS.favorite, AFFINITY_KINDS.disliked, AFFINITY_KINDS.other);
    expect(bars.map((bar) => bar.item_name)).toEqual([LIKED_NAME, DISLIKED_NAME, String(MILD_NAME_KEY)]);
    expect(shares_of(bars)).toEqual([1, DISLIKED_SHARE, MILD_SHARE]);
  });

  test('shows only the chosen kinds and keeps the length of each bar', () => {
    expect(genre_bars(AFFINITY_KINDS.disliked)).toEqual([
      { item_name: DISLIKED_NAME, affinity_value: DISLIKED_VALUE, kind: AFFINITY_KINDS.disliked, bar_share: DISLIKED_SHARE },
    ]);
    expect(shares_of(genre_bars(AFFINITY_KINDS.disliked, AFFINITY_KINDS.other))).toEqual([DISLIKED_SHARE, MILD_SHARE]);
    expect(genre_bars()).toEqual([]);
  });

  test('gives no length to a group of zero values and no bars to a group that is not stored', () => {
    const zero_group_shares = shares_of(bars_of(MEDIA_FIELD_NAMES.tags, AFFINITY_KINDS.other));
    const missing_group_bars = bars_of(MEDIA_FIELD_NAMES.studios, AFFINITY_KINDS.other);
    expect([zero_group_shares, missing_group_bars]).toEqual([[0], []]);
  });
});
