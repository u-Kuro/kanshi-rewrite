import { describe, expect, it } from 'vitest';
import { AFFINITY_KINDS } from './affinity_kind_constants';
import type { affinity_kind } from './affinity_kind';
import { rank_group_affinities } from './affinity_ranking';
import type { affinity_key } from './cluster_keys';
import type { affinity_entry } from './affinity_ranking';
import { taste_values } from './encoder_items_test_support';
import type { content_group } from './encoder_contents';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';

const TEN_POINT_SCALE = 10;
const ONE_POINT_SCALE = 1;
const GENRES_RANKING_GROUP = 'genres';
const TAGS_RANKING_GROUP = 'tags';
const EMPTY_RANKING_GROUP = 'nothing';
// Seven genres; the taste and the count of titles you scored high follow this order. Quiet has 0.008 on the ten point scale, under the minimum 0.01.
const RANKED_ACTION_TASTE = 0.9;
const RANKED_DRAMA_TASTE = 0.1;
const RANKED_COMEDY_TASTE = 0.8;
const RANKED_QUIET_TASTE = 0.5004;
const RANKED_GLOOMY_TASTE = 0.3;
const RANKED_MIXED_TASTE = 0.7;
const RANKED_ROUND_TASTE = 0.6537;
const RANKED_ACTION_LIKED_TITLES = 3;
const RANKED_MIXED_LIKED_TITLES = 2;
const GENRE_NAMES: readonly affinity_key[] = ['Action', 'Drama', 'Comedy', 'Quiet', 'Gloomy', 'Mixed', 'Round'];
const GENRE_TASTES = [RANKED_ACTION_TASTE, RANKED_DRAMA_TASTE, RANKED_COMEDY_TASTE, RANKED_QUIET_TASTE, RANKED_GLOOMY_TASTE, RANKED_MIXED_TASTE, RANKED_ROUND_TASTE];
const GENRE_LIKED_TITLES = [RANKED_ACTION_LIKED_TITLES, 0, 0, 0, 0, RANKED_MIXED_LIKED_TITLES, 0];
// The weak band of Alpha is neutral and that of Beta is high: a ranking that read the weak band would give other values.
const ALPHA_STRONG_TASTE = 0.95;
const BETA_STRONG_TASTE = 0.2;
const ALPHA_MEDIAN_RANK = 10;
const BETA_MEDIAN_RANK = 20;
const TAG_NAMES: readonly affinity_key[] = ['Alpha', 'Beta'];
const TAG_STRONG_TASTES = [ALPHA_STRONG_TASTE, BETA_STRONG_TASTE];
const TAG_WEAK_TASTES = [RANKED_QUIET_TASTE, RANKED_ACTION_TASTE];
const TAG_LIKED_TITLES = [1, 1];
const TAG_MEDIAN_RANKS = Float64Array.of(ALPHA_MEDIAN_RANK, BETA_MEDIAN_RANK);
// Hand worked on the ten point scale: (2 x taste - 1) x 10, rounded to 2 decimals.
const ACTION_VALUE = 8;
const DRAMA_VALUE = -ACTION_VALUE;
const COMEDY_VALUE = 6;
const GLOOMY_VALUE = -4;
const MIXED_VALUE = 4;
const ROUND_VALUE = 3.07;
const ALPHA_VALUE = 9;
const BETA_VALUE = -6;
// On the one point scale each value is a tenth of that, and Round rounds to 0.31.
const SMALL_ACTION_VALUE = 0.8;
const SMALL_DRAMA_VALUE = -SMALL_ACTION_VALUE;
const SMALL_COMEDY_VALUE = 0.6;
const SMALL_GLOOMY_VALUE = -0.4;
const SMALL_MIXED_VALUE = 0.4;
const SMALL_ROUND_VALUE = 0.31;
const { favorite, other, disliked } = AFFINITY_KINDS;

function codes_of(names: readonly affinity_key[]): Map<affinity_key, number> {
  return new Map(names.map((name, code): [affinity_key, number] => [name, code]));
}

function unbanded_group(
  group_name: string,
  base_name: content_group['base_name'],
  names: readonly affinity_key[],
  tastes: number[],
  liked_titles: number[],
): content_group {
  return {
    group_name,
    base_name,
    entries: { item_codes: codes_of(names), median_rank_of_item_code: null },
    values: taste_values(tastes, [], liked_titles),
  };
}

const GENRE_GROUP = unbanded_group(GENRES_RANKING_GROUP, ALGORITHM_FEATURES.genres, GENRE_NAMES, GENRE_TASTES, GENRE_LIKED_TITLES);
const TAG_GROUP: content_group = {
  group_name: TAGS_RANKING_GROUP,
  base_name: ALGORITHM_FEATURES.tags,
  entries: { item_codes: codes_of(TAG_NAMES), median_rank_of_item_code: TAG_MEDIAN_RANKS },
  values: taste_values(TAG_STRONG_TASTES, TAG_WEAK_TASTES, TAG_LIKED_TITLES),
};

function entry_of(item_key: affinity_key, affinity_value: number, kind: affinity_kind): affinity_entry {
  return { item_key, affinity_value, kind, contributes: true };
}

describe('rank_group_affinities', () => {
  it('ranks the items with an opinion by absolute value and equal values by key', () => {
    expect(rank_group_affinities(GENRE_GROUP, TEN_POINT_SCALE)).toEqual({
      group_name: GENRES_RANKING_GROUP,
      entries: [
        entry_of('Action', ACTION_VALUE, favorite),
        entry_of('Drama', DRAMA_VALUE, disliked),
        entry_of('Comedy', COMEDY_VALUE, other),
        entry_of('Gloomy', GLOOMY_VALUE, disliked),
        entry_of('Mixed', MIXED_VALUE, favorite),
        entry_of('Round', ROUND_VALUE, other),
      ],
    });
  });

  it('leaves out an item whose value is under the minimum value', () => {
    const ranked_keys = rank_group_affinities(GENRE_GROUP, TEN_POINT_SCALE).entries.map((ranked) => ranked.item_key);
    expect(ranked_keys).not.toContain('Quiet');
  });

  it('reads the strong band of a banded group', () => {
    expect(rank_group_affinities(TAG_GROUP, TEN_POINT_SCALE).entries).toEqual([
      entry_of('Alpha', ALPHA_VALUE, favorite),
      entry_of('Beta', BETA_VALUE, disliked),
    ]);
  });

  it('scales the values to the top score of the user', () => {
    expect(rank_group_affinities(GENRE_GROUP, ONE_POINT_SCALE).entries).toEqual([
      entry_of('Action', SMALL_ACTION_VALUE, favorite),
      entry_of('Drama', SMALL_DRAMA_VALUE, disliked),
      entry_of('Comedy', SMALL_COMEDY_VALUE, other),
      entry_of('Gloomy', SMALL_GLOOMY_VALUE, disliked),
      entry_of('Mixed', SMALL_MIXED_VALUE, favorite),
      entry_of('Round', SMALL_ROUND_VALUE, other),
    ]);
  });

  it('gives no entries for a group without items', () => {
    const nothing_group = unbanded_group(EMPTY_RANKING_GROUP, ALGORITHM_FEATURES.studios_main, [], [], []);
    expect(rank_group_affinities(nothing_group, TEN_POINT_SCALE).entries).toEqual([]);
  });
});
