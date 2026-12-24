import type { feature_row } from './feature_row';
import { CATEGORICAL_COLUMNS } from './feature_constants';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { list_row_contents } from './encoder_contents';
import type { content_group, row_contents } from './encoder_contents';
import { describe, expect, it } from 'vitest';
import type { affinity_key } from './cluster_keys';
import type { item_code_source } from './encoder_items';
import { taste_values } from './encoder_items_test_support';
import { GENRE_ACTION, GENRE_DRAMA, STUDIO_FIRST, TAG_MECHA, TAG_SPACE, row_of } from './feature_row_test_support';

const GENRES_GROUP = 'genres';
const TAGS_GROUP = 'tags';
const STUDIOS_GROUP = 'studios';
const GENRE_COMEDY = 'Slapstick';
const GENRE_UNSEEN = 'Never seen genre';
const COMEDY_CODE = 2;
const MECHA_MEDIAN_RANK = 55;
const SPACE_MEDIAN_RANK = 65;
// Item values of the pool: the favourite and the comedy are both high, but only the favourite has a title the list scored high.
const ACTION_TASTE = 0.9;
const DRAMA_TASTE = 0.1;
const COMEDY_TASTE = 0.8;
const ACTION_LIKED_TITLES = 3;
const MECHA_STRONG_TASTE = 0.6537;
const MECHA_WEAK_TASTE = 0.2;
// The space tag has rank 47 under its median 65, so it reads the weak band; its strong band value would make it a favourite.
const SPACE_STRONG_TASTE = 0.95;
const SPACE_WEAK_TASTE = 0.5004;
const STUDIO_TASTE = 0.2;
const MAX_SCORE = 10;
const SMALL_MAX_SCORE = 1;
// Hand worked: (2 x taste - 1) x top score, rounded to 2 decimals; the space tag gives 0.008, under the minimum value 0.01.
const FAVORITE_VALUE = 8;
const DISLIKED_VALUE = -FAVORITE_VALUE;
const COMEDY_VALUE = 6;
const STUDIO_VALUE = -COMEDY_VALUE;
const MECHA_VALUE = 3.07;
const SMALL_COMEDY_VALUE = 0.6;
const SMALL_MECHA_VALUE = 0.31;

const GENRE_CODES = new Map<affinity_key, number>([
  [GENRE_ACTION, 0],
  [GENRE_DRAMA, 1],
  [GENRE_COMEDY, COMEDY_CODE],
]);
const TAG_CODES = new Map<affinity_key, number>([
  [TAG_SPACE, 1],
  [TAG_MECHA, 0],
]);
const STUDIO_CODES = new Map<affinity_key, number>([[STUDIO_FIRST, 0]]);
const TITLE_ROW = row_of({ genres: [GENRE_ACTION, GENRE_DRAMA, GENRE_COMEDY, GENRE_UNSEEN] });

function without_bands(item_codes: Map<affinity_key, number>): item_code_source {
  return { item_codes, median_rank_of_item_code: null };
}

const CONTENT_GROUPS: readonly content_group[] = [
  {
    group_name: GENRES_GROUP,
    base_name: ALGORITHM_FEATURES.genres,
    entries: without_bands(GENRE_CODES),
    values: taste_values([ACTION_TASTE, DRAMA_TASTE, COMEDY_TASTE], [], [ACTION_LIKED_TITLES, 0, 0]),
  },
  {
    group_name: TAGS_GROUP,
    base_name: ALGORITHM_FEATURES.tags,
    entries: { item_codes: TAG_CODES, median_rank_of_item_code: Float64Array.of(MECHA_MEDIAN_RANK, SPACE_MEDIAN_RANK) },
    values: taste_values([MECHA_STRONG_TASTE, SPACE_STRONG_TASTE], [MECHA_WEAK_TASTE, SPACE_WEAK_TASTE], [1, 1]),
  },
  {
    group_name: STUDIOS_GROUP,
    base_name: ALGORITHM_FEATURES.studios_main,
    entries: without_bands(STUDIO_CODES),
    values: taste_values([STUDIO_TASTE], [], [0]),
  },
];

function contents_at(max_score: number): row_contents {
  return list_row_contents(CONTENT_GROUPS, TITLE_ROW, max_score);
}

/** The record a result holds per group: the listed items of the genres, the tags and the studios. */
function expected_groups(
  genre_items: Record<string, number>,
  tag_items: Record<string, number>,
  studio_items: Record<string, number>,
): Record<string, Record<string, number>> {
  return { [GENRES_GROUP]: genre_items, [TAGS_GROUP]: tag_items, [STUDIOS_GROUP]: studio_items };
}

describe('list_row_contents', () => {
  it('lists an item as a favourite when its value is high and the list scored one of its titles high', () => {
    expect(contents_at(MAX_SCORE).favorite_contents).toEqual(expected_groups({ [GENRE_ACTION]: FAVORITE_VALUE }, {}, {}));
  });

  it('lists a high item without a high scored title and a middle item among the others, each read in its band', () => {
    const { other_contents } = contents_at(MAX_SCORE);
    expect(other_contents[GENRES_GROUP]).toEqual({ [GENRE_COMEDY]: COMEDY_VALUE });
    expect(other_contents[TAGS_GROUP]).toEqual({ [TAG_MECHA]: MECHA_VALUE });
    expect(other_contents[STUDIOS_GROUP]).toEqual({});
  });

  it('lists an item as disliked when its value is low, with a negative value', () => {
    expect(contents_at(MAX_SCORE).disliked_contents).toStrictEqual(expected_groups({ [GENRE_DRAMA]: DISLIKED_VALUE }, {}, { [STUDIO_FIRST]: STUDIO_VALUE }));
  });

  it('scales the values by the top score and leaves out a value under the minimum and an item the pool never saw', () => {
    expect(contents_at(SMALL_MAX_SCORE).other_contents).toEqual(expected_groups({ [GENRE_COMEDY]: SMALL_COMEDY_VALUE }, { [TAG_MECHA]: SMALL_MECHA_VALUE }, {}));
  });
});

const SHARED_CATEGORY_KEY = 'category_value';
const CATEGORY_ROW: feature_row = { ...row_of({}), categories: CATEGORICAL_COLUMNS.map(() => SHARED_CATEGORY_KEY) };
const CATEGORY_GROUPS: readonly content_group[] = CATEGORICAL_COLUMNS.map((column) => ({
  group_name: column,
  base_name: column,
  entries: without_bands(new Map<affinity_key, number>([[SHARED_CATEGORY_KEY, 0]])),
  values: taste_values([COMEDY_TASTE], [], [0]),
}));

function expect_other_category_items(row: feature_row, column_items: Record<string, number>): void {
  const expected_contents = Object.fromEntries(CATEGORICAL_COLUMNS.map((column) => [column, column_items]));
  expect(list_row_contents(CATEGORY_GROUPS, row, MAX_SCORE).other_contents).toEqual(expected_contents);
}

describe('single-value columns', () => {
  it('list the value of a title under every column, and nothing for a title without one', () => {
    expect_other_category_items(CATEGORY_ROW, { [SHARED_CATEGORY_KEY]: COMEDY_VALUE });
    expect_other_category_items(row_of({}), {});
  });
});
