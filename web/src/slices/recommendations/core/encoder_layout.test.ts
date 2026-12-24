import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { cluster_name, cut_is_at_or_below } from './cluster_keys';
import type { number_cluster, affinity_key } from './cluster_keys';
import { CLUSTER_DENSITY_METHOD } from './cluster_keys_constants';
import { build_layout, collect_vocabularies } from './encoder_layout';
import type { base_vocabulary } from './encoder_layout';
import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS } from './feature_constants';
import { GENRE_ACTION, GENRE_DRAMA, row_of, leading_number_columns } from './feature_row_test_support';
import { FORMAT_TV } from './media_score_modes_constants';
import { describe, expect, test } from 'vitest';

const FORMAT_MOVIE = 'MOVIE';
const GENRE_COMEDY = 'Comedy';
const LOW_SCORE = 30;
const SCORE_CUT = 50;
const LOW_CLUSTER = 0;
const HIGH_CLUSTER = 1;
const SCORE_CLUSTER: number_cluster = {
  name: cluster_name(ALGORITHM_FEATURES.weighted_score, CLUSTER_DENSITY_METHOD),
  column_index: NUMBER_COLUMNS.indexOf(ALGORITHM_FEATURES.weighted_score),
  cuts: Float64Array.of(SCORE_CUT),
  cut_comparison: cut_is_at_or_below,
};

function keys_of(vocabularies: readonly base_vocabulary[], base_name: string): ReadonlySet<affinity_key> | undefined {
  return vocabularies.find((vocabulary) => vocabulary.base_name === base_name)?.keys;
}

describe('collect_vocabularies', () => {
  const collected = collect_vocabularies(
    [row_of({}), row_of({ format: FORMAT_MOVIE, genres: [GENRE_COMEDY], weighted_score: LOW_SCORE })],
    [SCORE_CLUSTER],
  );

  test('lists the bases: the categories, the multi values, then the clusterings', () => {
    expect(collected.map((vocabulary) => vocabulary.base_name)).toEqual([...CATEGORICAL_COLUMNS, ...MULTI_VALUE_COLUMNS, SCORE_CLUSTER.name]);
  });

  test('collects each key of each base once', () => {
    expect(keys_of(collected, ALGORITHM_FEATURES.format)).toEqual(new Set([FORMAT_TV, FORMAT_MOVIE]));
    expect(keys_of(collected, ALGORITHM_FEATURES.genres)).toEqual(new Set([GENRE_ACTION, GENRE_DRAMA, GENRE_COMEDY]));
    expect(keys_of(collected, SCORE_CLUSTER.name)).toEqual(new Set([LOW_CLUSTER, HIGH_CLUSTER]));
  });

  test('adds no key for an unknown number', () => {
    const unknown_score = collect_vocabularies([row_of({ weighted_score: null })], [SCORE_CLUSTER]);
    expect(keys_of(unknown_score, SCORE_CLUSTER.name)).toEqual(new Set());
  });
});

describe('build_layout', () => {
  const BRACKET_GENRE = 'x[';
  const ANGLE_GENRE = 'x<';
  const CLUSTER_TWO = 2;
  const CLUSTER_TEN = 10;
  const LAST_KEY_POSITION = 2;
  const CLUSTER_AFFINITY_INDEX = 21; // 6 categories, then 5 multi value bases with 3 statistics each, so the clustering comes next
  const BASE_AFFINITY_COUNT = 22; // 6 categories + 5 multi value bases x 3 statistics + 1 clustering
  const GROUP_AFFINITY_COUNT = 27; // (8 groups + overall) x 3 statistics
  const TINY_KEYS = new Map<string, readonly affinity_key[]>([
    [ALGORITHM_FEATURES.media_type, ['MANGA', 'ANIME']],
    [ALGORITHM_FEATURES.genres, [BRACKET_GENRE, ANGLE_GENRE]],
    [ALGORITHM_FEATURES.studios_main, ['Studio A']],
    [SCORE_CLUSTER.name, [CLUSTER_TEN, CLUSTER_TWO, 1]],
  ]);
  const tiny_vocabularies = collect_vocabularies([], [SCORE_CLUSTER]).map((vocabulary) => ({
    base_name: vocabulary.base_name,
    keys: new Set<affinity_key>(TINY_KEYS.get(vocabulary.base_name)),
  }));
  const layout = build_layout(tiny_vocabularies);
  const value_names = [
    'media_type__ANIME',
    'media_type__MANGA',
    'genres__x_',
    'genres__x__',
    'weighted_score_density_cluster__1',
    'weighted_score_density_cluster__2',
    'weighted_score_density_cluster__10',
  ];

  function block_of(base_name: string): (typeof layout.blocks)[number] | undefined {
    return layout.blocks[layout.bases.indexOf(base_name)];
  }

  test('starts with the number columns, then the sorted values of each base, with unsafe characters and repeats cleaned', () => {
    expect(leading_number_columns(layout.feature_names)).toEqual(NUMBER_COLUMNS);
    expect(layout.feature_names.slice(NUMBER_COLUMNS.length, layout.affinity_offset)).toEqual(value_names);
    expect(layout.affinity_offset).toBe(NUMBER_COLUMNS.length + value_names.length);
  });

  test('gives a base its offset and the position of each value, numbers sorted as numbers', () => {
    const type_block = block_of(ALGORITHM_FEATURES.media_type);
    const score_block = block_of(SCORE_CLUSTER.name);
    expect(layout.feature_names[type_block?.offset ?? -1]).toBe('media_type__ANIME');
    expect(type_block?.positions.get('MANGA')).toBe(1);
    expect(layout.feature_names[score_block?.offset ?? -1]).toBe('weighted_score_density_cluster__1');
    expect([...(score_block?.positions.keys() ?? [])]).toEqual([1, CLUSTER_TWO, CLUSTER_TEN]);
    expect(score_block?.positions.get(CLUSTER_TEN)).toBe(LAST_KEY_POSITION);
  });

  test.each([ALGORITHM_FEATURES.studios_main, ALGORITHM_FEATURES.studios_credited])('gives no value columns to %s', (studio_base) => {
    expect(block_of(studio_base)).toBeNull();
  });

  test('names the affinities: a base each, three for a multi value base, then three per group and for overall', () => {
    const head_names = [
      'media_type_affinity',
      'format_affinity',
      'season_affinity',
      'country_affinity',
      'release_status_affinity',
      'origin_affinity',
      'genres_mean_affinity',
      'genres_min_affinity',
      'genres_max_affinity',
    ];
    const window_names = ['weighted_score_density_cluster_affinity', 'identity_mean_affinity', 'identity_min_affinity', 'identity_max_affinity'];
    const overall_names = ['overall_mean_affinity', 'overall_min_affinity', 'overall_max_affinity'];
    const window_start = layout.affinity_offset + CLUSTER_AFFINITY_INDEX;
    expect(layout.feature_names.slice(layout.affinity_offset, layout.affinity_offset + head_names.length)).toEqual(head_names);
    expect(layout.feature_names.slice(window_start, window_start + window_names.length)).toEqual(window_names);
    expect(layout.feature_names.slice(-overall_names.length)).toEqual(overall_names);
  });

  test('counts every feature and keeps the names unique', () => {
    expect(layout.feature_names).toHaveLength(layout.affinity_offset + BASE_AFFINITY_COUNT + GROUP_AFFINITY_COUNT);
    expect(new Set(layout.feature_names).size).toBe(layout.feature_names.length);
  });
});
