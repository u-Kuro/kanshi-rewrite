import { describe, expect, it } from 'vitest';
import { kdi_valley_breaks } from './kdi_valley_breaks';
import { CLUSTER_DEGREE_METHOD, CLUSTER_DENSITY_METHOD } from './cluster_keys_constants';
import { contiguous_log_count_jenks_breaks } from './jenks_breaks';
import { CLUSTER_METHODS, cluster_keys, cut_is_at_or_below, cut_is_below, media_group, row_keys, type number_cluster } from './cluster_keys';
import type { feature_row } from './feature_row';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable code (old lines 1271-1290) in node on the same inputs. */
interface golden_cluster {
  readonly column_index: number;
  readonly method: string;
  readonly cuts: string;
}
interface golden_keys_case {
  readonly name: string;
  readonly categories: string;
  readonly multi_values: string;
  readonly numbers: string;
  readonly clusters: readonly golden_cluster[];
  readonly keys: string;
  readonly group: string;
}

const GOLDEN_CASES: readonly golden_keys_case[] = [
  {
    name: 'a value on a boundary: density puts it above',
    categories: 'ANIME TV null JP FINISHED',
    multi_values: 'Action Comedy|Drama|',
    numbers: '7.5 40 NaN',
    clusters: [{ column_index: 0, method: 'density', cuts: '5 7.5' }],
    keys: '[["ANIME"],["TV"],[],["JP"],["FINISHED"],["Action","Comedy"],["Drama"],[],[2]]',
    group: 'ANIME',
  },
  {
    name: 'a value on a boundary: degree keeps it below',
    categories: 'ANIME TV null JP RELEASING',
    multi_values: 'Action|Comedy Drama|',
    numbers: '7.5 41 NaN',
    clusters: [{ column_index: 0, method: 'degree', cuts: '5 7.5' }],
    keys: '[["ANIME"],["TV"],[],["JP"],["RELEASING"],["Action"],["Comedy","Drama"],[],[1]]',
    group: 'ANIME',
  },
  {
    name: 'an unknown number has no cluster key and a null category no key',
    categories: 'null TV SPRING null FINISHED',
    multi_values: '|Drama Seinen|',
    numbers: '7.5 40 NaN',
    clusters: [{ column_index: 2, method: 'density', cuts: '1' }, { column_index: 1, method: 'degree', cuts: '10 20 30' }],
    keys: '[[],["TV"],["SPRING"],[],["FINISHED"],[],["Drama","Seinen"],[],[],[3]]',
    group: 'None',
  },
  {
    name: 'a row without clusterings',
    categories: 'MANGA ONE_SHOT',
    multi_values: 'Mystery',
    numbers: '1 2',
    clusters: [],
    keys: '[["MANGA"],["ONE_SHOT"],["Mystery"]]',
    group: 'MANGA',
  },
  {
    name: 'a value above every boundary',
    categories: 'ANIME MOVIE',
    multi_values: '',
    numbers: '100 3',
    clusters: [{ column_index: 1, method: 'density', cuts: '' }, { column_index: 0, method: 'degree', cuts: '10 20 30 50' }],
    keys: '[["ANIME"],["MOVIE"],[],[0],[4]]',
    group: 'ANIME',
  },
];

const NULL_CATEGORY = 'null';

function row_of_case(keys_case: golden_keys_case): feature_row {
  return {
    media_id: 0,
    numbers: parse_numbers(keys_case.numbers),
    categories: keys_case.categories.split(' ').map((category) => (category === NULL_CATEGORY ? null : category)),
    multi_values: keys_case.multi_values.split('|').map((group_text) => group_text.split(' ').filter((multi_value) => multi_value !== '')),
    tag_weights: [],
    relation_weights: [],
  };
}

function clusters_of_case(keys_case: golden_keys_case): number_cluster[] {
  return keys_case.clusters.map((golden) => ({
    name: golden.method,
    column_index: golden.column_index,
    cuts: Float64Array.from(parse_numbers(golden.cuts)),
    cut_comparison: golden.method === CLUSTER_DENSITY_METHOD ? cut_is_at_or_below : cut_is_below,
  }));
}

describe('cluster_keys, row_keys and media_group', () => {
  it.each(GOLDEN_CASES)('match the old keys: $name', (keys_case) => {
    const case_row = row_of_case(keys_case);
    expect(JSON.stringify(row_keys(case_row, clusters_of_case(keys_case)))).toBe(keys_case.keys);
    expect(media_group(case_row)).toBe(keys_case.group);
  });

  it('asks a cluster only for its own column', () => {
    const asked_columns: number[] = [];
    const sample_cluster: number_cluster = { name: 'sample', column_index: 3, cuts: Float64Array.from(parse_numbers('4')), cut_comparison: cut_is_below };
    const keys = cluster_keys([sample_cluster], (column_index) => {
      asked_columns.push(column_index);
      return Number.POSITIVE_INFINITY;
    });
    expect(keys).toEqual([[1]]);
    expect(asked_columns).toEqual([sample_cluster.column_index]);
  });

  it('wires the two methods to the density and degree boundaries', () => {
    const sample_values = Float64Array.from(parse_numbers('1 2 2 3 3 3 10 11 11 12 12 12 12 12'));
    const fitted = new Map(CLUSTER_METHODS.map((method) => [method.method_name, method.fit_cuts(sample_values)]));
    expect(Array.from(fitted.keys())).toEqual([CLUSTER_DENSITY_METHOD, CLUSTER_DEGREE_METHOD]);
    expect(fitted.get(CLUSTER_DENSITY_METHOD)).toEqual(kdi_valley_breaks(sample_values));
    expect(fitted.get(CLUSTER_DEGREE_METHOD)).toEqual(contiguous_log_count_jenks_breaks(sample_values));
  });
});
