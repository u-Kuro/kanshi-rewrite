import { cluster_pair_names } from './cluster_keys';
import { describe, expect, test } from 'vitest';
import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS } from './feature_constants';
import {
  AFFINITY_GROUPS,
  AFFINITY_GROUP_NAMES,
  CONTENT_BASES,
  CONTENT_DISLIKED_SHARE,
  CONTENT_FAVORITE_SHARE,
  OVERALL_LEAVES,
} from './feature_encoder_constants';
import type { affinity_formula } from './feature_encoder_constants';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';

const OLD_FAVORITE_SHARE = 0.7;
const SCORE_PAIR = ['weighted_score_density_cluster', 'weighted_score_degree_cluster'];
const KNOWN_BASES: ReadonlySet<string> = new Set<string>([
  ...CATEGORICAL_COLUMNS,
  ...MULTI_VALUE_COLUMNS,
  ...NUMBER_COLUMNS.flatMap((column_name) => cluster_pair_names(column_name)),
]);

function leaves_of(formula: affinity_formula): readonly string[] {
  return typeof formula === 'string' ? [formula] : formula.flatMap((member) => leaves_of(member));
}

function unknown_bases(base_names: readonly string[]): readonly string[] {
  return base_names.filter((base_name) => !KNOWN_BASES.has(base_name));
}

describe('affinity groups', () => {
  test('are named and ordered like the old GROUPS, with the overall group last', () => {
    expect(AFFINITY_GROUP_NAMES).toEqual([
      'identity',
      'origin',
      'content',
      'production',
      'production_breadth',
      'relations_breadth',
      'length',
      'content_breadth',
      'overall',
    ]);
  });

  test('name the density cluster before the degree cluster of a number', () => {
    expect(cluster_pair_names(ALGORITHM_FEATURES.weighted_score)).toEqual(SCORE_PAIR);
  });

  test('keep the nested shape of the length group', () => {
    expect(AFFINITY_GROUPS.length).toEqual([
      ['episodes_density_cluster', 'episodes_degree_cluster'],
      [
        ['chapters_density_cluster', 'chapters_degree_cluster'],
        ['volumes_density_cluster', 'volumes_degree_cluster'],
      ],
    ]);
  });

  test.each(Object.entries<readonly affinity_formula[]>(AFFINITY_GROUPS))('every leaf of the %s group is an affinity base', (group_name, formulas) => {
    expect(unknown_bases(formulas.flatMap((formula) => leaves_of(formula))), group_name).toEqual([]);
  });
});

describe('overall leaves', () => {
  test('are the four plain bases and the cluster pairs of five numbers', () => {
    expect(unknown_bases(OVERALL_LEAVES)).toEqual([]);
    expect(OVERALL_LEAVES).toEqual([
      'release_status',
      'season',
      'country',
      'relations',
      'duration_density_cluster',
      'duration_degree_cluster',
      'popularity_density_cluster',
      'popularity_degree_cluster',
      'weighted_score_density_cluster',
      'weighted_score_degree_cluster',
      'favourites_rate_density_cluster',
      'favourites_rate_degree_cluster',
      'season_year_density_cluster',
      'season_year_degree_cluster',
    ]);
  });
});

describe('content lists', () => {
  test('list the item values of genres, tags, the main studios and the single-value columns', () => {
    expect(unknown_bases(Object.values(CONTENT_BASES))).toEqual([]);
    expect(CONTENT_BASES.studios).toBe('studios_main');
  });

  test('keep the shares of the old worker', () => {
    expect(CONTENT_FAVORITE_SHARE).toBe(OLD_FAVORITE_SHARE);
    expect(CONTENT_DISLIKED_SHARE).toBe(1 - OLD_FAVORITE_SHARE);
  });
});
