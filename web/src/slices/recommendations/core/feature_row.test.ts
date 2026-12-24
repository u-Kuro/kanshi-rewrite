import { CATEGORICAL_COLUMNS, MEDIA_TYPE_MANGA, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS } from './feature_constants';
import { describe, expect, test } from 'vitest';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import type { multi_value_column, number_column, categorical_column } from './feature_constants';
import { feature_media_schema } from './feature_media';
import type { feature_media } from './feature_media';
import * as valibot from 'valibot';
import {
  BASE_CATEGORY_FIELDS,
  BASE_GENRES,
  BASE_MEDIA,
  BASE_NUMBER_FIELDS,
  BASE_RELATION_TYPES,
  BASE_TAGS,
  DECIMAL_SEASON_YEAR,
  FAVOURITES,
  MEDIA_ID,
  POPULARITY,
  RELATION_SEQUEL,
  RELATION_SIDE_STORY,
  SOURCE_LIGHT_NOVEL,
  STUDIO_FIRST,
  STUDIO_FIRST_CREDITED,
  STUDIO_FIRST_MAIN,
  STUDIO_SECOND,
  STUDIO_SECOND_CREDITED,
  TAG_MECHA,
  TAG_MECHA_ENTRY,
  TAG_RANK_HIGH,
  TAG_RANK_LOW,
  TAG_SPACE,
  TAG_SPACE_ENTRY,
  UNKNOWN,
  media_with,
  multi_values_of,
  number_of,
  row_of,
} from './feature_row_test_support';

const UNKNOWN_MEDIA_TYPE = 'NOVEL';
const UNKNOWN_FIELD_NAME = 'surprise';
const FRACTIONAL_MEDIA_ID = 1.5;
const ZERO_POPULARITY = 0;
const TAG_RANK_REPLACED = 75;
const SEQUEL_EDGE_COUNT = 2;

const EXPECTED_NUMBERS = {
  ...BASE_NUMBER_FIELDS,
  favourites_rate: FAVOURITES / POPULARITY,
  chapters: UNKNOWN,
  volumes: UNKNOWN,
  tags_count: BASE_TAGS.length,
  genres_count: BASE_GENRES.length,
  studios_main_count: 1,
  studios_credited_count: 1,
  relations_count: BASE_RELATION_TYPES.length,
  season_year: DECIMAL_SEASON_YEAR,
} satisfies Record<number_column, number>;

const EXPECTED_CATEGORIES = { ...BASE_CATEGORY_FIELDS, origin: SOURCE_LIGHT_NOVEL } satisfies Record<categorical_column, string>;

const EXPECTED_MULTI_VALUES = {
  genres: BASE_GENRES,
  tags: [TAG_MECHA, TAG_SPACE],
  relations: [RELATION_SEQUEL, RELATION_SIDE_STORY],
  studios_main: [STUDIO_FIRST],
  studios_credited: [STUDIO_SECOND],
} satisfies Record<multi_value_column, readonly string[]>;

const REPEATED_TAGS = [TAG_MECHA_ENTRY, TAG_SPACE_ENTRY, { name: TAG_MECHA, rank: TAG_RANK_REPLACED }];
const REPEATED_STUDIOS = [STUDIO_FIRST_MAIN, STUDIO_SECOND_CREDITED, STUDIO_FIRST_CREDITED];
const FAVOURITES_RATE_OVERRIDES: readonly Partial<feature_media>[] = [{ favourites: 0 }, { popularity: ZERO_POPULARITY }, { favourites: null }];

describe('build_feature_row', () => {
  test('follows the column lists of the constants', () => {
    const row = row_of({});
    expect([row.numbers.length, row.categories.length, row.multi_values.length]).toEqual([
      NUMBER_COLUMNS.length,
      CATEGORICAL_COLUMNS.length,
      MULTI_VALUE_COLUMNS.length,
    ]);
    expect(row.media_id).toBe(MEDIA_ID);
  });

  test('maps every number column', () => {
    expect(row_of({}).numbers).toEqual(NUMBER_COLUMNS.map((column) => EXPECTED_NUMBERS[column]));
  });

  test('maps every category column, the origin from the media source', () => {
    expect(row_of({}).categories).toEqual(CATEGORICAL_COLUMNS.map((column) => EXPECTED_CATEGORIES[column]));
  });

  test('lists the multi values of every column', () => {
    expect(row_of({}).multi_values).toEqual(MULTI_VALUE_COLUMNS.map((column) => EXPECTED_MULTI_VALUES[column]));
  });

  test('weighs tags by rank and relations by edge count', () => {
    const { tag_weights, relation_weights } = row_of({});
    expect([tag_weights, relation_weights]).toEqual([[TAG_RANK_HIGH, TAG_RANK_LOW], [SEQUEL_EDGE_COUNT, 1]]);
  });

  test('turns 0 into unknown except in the columns where 0 is real', () => {
    const row = row_of({ weighted_score: 0, episodes: 0, duration: 0, tags: [], genres: [], studios: [], relation_types: [] });
    const unknown_columns = [
      MEDIA_FIELD_NAMES.weighted_score,
      MEDIA_FIELD_NAMES.episodes,
      MEDIA_FIELD_NAMES.duration,
      ALGORITHM_FEATURES.tags_count,
      ALGORITHM_FEATURES.studios_main_count,
    ];
    expect(unknown_columns.map((column) => number_of(row, column))).toEqual(unknown_columns.map(() => UNKNOWN));
    expect(number_of(row, ALGORITHM_FEATURES.relations_count)).toBe(0);
  });

  test('keeps a favourites rate of 0, but has none without popularity or favourites', () => {
    const rates = FAVOURITES_RATE_OVERRIDES.map((overrides) => number_of(row_of(overrides), ALGORITHM_FEATURES.favourites_rate));
    expect(rates).toEqual([0, UNKNOWN, UNKNOWN]);
  });

  test('lets the last tag rank and the last studio role win but keeps the first position', () => {
    const row = row_of({ tags: REPEATED_TAGS, studios: REPEATED_STUDIOS });
    expect(multi_values_of(row, MEDIA_FIELD_NAMES.tags)).toEqual([TAG_MECHA, TAG_SPACE]);
    expect(row.tag_weights).toEqual([TAG_RANK_REPLACED, TAG_RANK_LOW]);
    expect(multi_values_of(row, ALGORITHM_FEATURES.studios_main)).toEqual([]);
    expect(multi_values_of(row, ALGORITHM_FEATURES.studios_credited)).toEqual([STUDIO_FIRST, STUDIO_SECOND]);
    expect(number_of(row, ALGORITHM_FEATURES.tags_count)).toBe(REPEATED_TAGS.length);
  });
});

function is_accepted(candidate: unknown): boolean {
  return valibot.safeParse(feature_media_schema, candidate).success;
}

describe('feature_media_schema', () => {
  const REJECTED_CASES = [
    { label: 'an unknown field', candidate: { ...BASE_MEDIA, [UNKNOWN_FIELD_NAME]: 1 } },
    { label: 'an unknown media type', candidate: { ...BASE_MEDIA, media_type: UNKNOWN_MEDIA_TYPE } },
    { label: 'a fractional media id', candidate: { ...BASE_MEDIA, media_id: FRACTIONAL_MEDIA_ID } },
    { label: 'an infinite AniList weighted score', candidate: { ...BASE_MEDIA, weighted_score: Number.POSITIVE_INFINITY } },
  ];

  test.each(REJECTED_CASES)('rejects $label', ({ candidate }) => {
    expect(is_accepted(candidate)).toBe(false);
  });

  test('accepts both media types', () => {
    expect([BASE_MEDIA, media_with({ media_type: MEDIA_TYPE_MANGA })].map(is_accepted)).toEqual([true, true]);
  });
});
