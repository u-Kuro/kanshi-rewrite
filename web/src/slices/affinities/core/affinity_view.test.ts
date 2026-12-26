import { describe, expect, test } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { AFFINITY_KINDS } from '../../recommendations';
import type { affinity_kind, affinity_ranking_record } from '../../recommendations';
import { list_affinity_bars, list_ranked_groups } from './affinity_view';
import type { affinity_bar } from './affinity_view';
import { FILTER_AFFINITY_KINDS } from './affinity_view_constants';
import type { affinity_group_name } from './affinity_view_constants';

const STRONGEST_VALUE = 8;
const DISLIKED_VALUE = -6;
const MILD_VALUE = 2;
const DISLIKED_SHARE = 0.75;
const MILD_SHARE = 0.25;
const NOT_FED = false;
const LIKED_TAG_RANK = 30;
const DISLIKED_TAG_RANK = 90;
const LIKED_NAME = 'Mystery';
const DISLIKED_NAME = 'Sports';
const MILD_NAME_KEY = 17;

function ranked(item_key: string | number, affinity_value: number, kind: affinity_kind, contributes = true) {
  return { item_key, affinity_value, kind, contributes };
}

function tag_group(entries: affinity_ranking_record[number]['entries']) {
  return { group_name: MEDIA_FIELD_NAMES.tags, entries };
}

const STORED_RANKINGS: affinity_ranking_record = [
  tag_group([ranked(LIKED_NAME, 0, AFFINITY_KINDS.other)]),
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
  return bars.map((bar) => (bar.contributes ? bar.bar_share : null));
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
      { item_name: DISLIKED_NAME, affinity_value: DISLIKED_VALUE, kind: AFFINITY_KINDS.disliked, bar_share: DISLIKED_SHARE, contributes: true },
    ]);
    expect(shares_of(genre_bars(AFFINITY_KINDS.disliked, AFFINITY_KINDS.other))).toEqual([DISLIKED_SHARE, MILD_SHARE]);
    expect(genre_bars()).toEqual([]);
  });

  test('lists the values the model is not fed last, by tag rank, and only with every kind shown', () => {
    const rankings: affinity_ranking_record = [
      tag_group([
        ranked(LIKED_NAME, STRONGEST_VALUE, AFFINITY_KINDS.favorite, NOT_FED),
        ranked(MILD_NAME_KEY, MILD_VALUE, AFFINITY_KINDS.other),
        ranked(DISLIKED_NAME, DISLIKED_VALUE, AFFINITY_KINDS.disliked, NOT_FED),
      ]),
    ];
    const tag_ranks = new Map([[LIKED_NAME, LIKED_TAG_RANK], [DISLIKED_NAME, DISLIKED_TAG_RANK]]);
    const title_tag_bars = (shown_kinds: readonly affinity_kind[]) => list_affinity_bars(rankings, MEDIA_FIELD_NAMES.tags, new Set(shown_kinds), tag_ranks);
    expect(title_tag_bars(FILTER_AFFINITY_KINDS)).toEqual([
      { item_name: String(MILD_NAME_KEY), affinity_value: MILD_VALUE, kind: AFFINITY_KINDS.other, bar_share: 1, contributes: true },
      { item_name: DISLIKED_NAME, contributes: false, tag_rank: DISLIKED_TAG_RANK },
      { item_name: LIKED_NAME, contributes: false, tag_rank: LIKED_TAG_RANK },
    ]);
    expect(title_tag_bars([AFFINITY_KINDS.favorite])).toHaveLength(0);
  });

  test('gives no length to a group of zero values and no bars to a group that is not stored', () => {
    const zero_group_shares = shares_of(bars_of(MEDIA_FIELD_NAMES.tags, AFFINITY_KINDS.other));
    const missing_group_bars = bars_of(MEDIA_FIELD_NAMES.studios, AFFINITY_KINDS.other);
    expect([zero_group_shares, missing_group_bars]).toEqual([[0], []]);
  });
});
