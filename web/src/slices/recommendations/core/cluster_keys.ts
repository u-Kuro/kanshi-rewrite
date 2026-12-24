import {
  CLUSTER_DEGREE_METHOD,
  CLUSTER_DENSITY_METHOD,
  CLUSTER_NAME_SEPARATOR,
  CLUSTER_NAME_SUFFIX,
  MEDIA_GROUP_NONE,
} from './cluster_keys_constants';
import type { number_column } from './feature_constants';
import type { feature_row } from './feature_row';
import { contiguous_log_count_jenks_breaks } from './jenks_breaks';
import { kdi_valley_breaks } from './kdi_valley_breaks';
import { number_at } from './number_access';

/** Whether a boundary lies below a value, which puts the value in a higher cluster. */
export type cut_comparison = (cut: number, value: number) => boolean;

/** A value on a boundary is in the higher cluster. */
export function cut_is_at_or_below(cut: number, value: number): boolean {
  return cut <= value;
}

/** A value on a boundary is in the lower cluster. */
export function cut_is_below(cut: number, value: number): boolean {
  return cut < value;
}

/** One way to cut the values of a number column into clusters (old CLUSTER_METHODS entry). */
export interface cluster_method {
  readonly method_name: string;
  readonly fit_cuts: (values: Float64Array) => Float64Array;
  readonly cut_comparison: cut_comparison;
}

export const CLUSTER_METHODS: readonly cluster_method[] = [
  { method_name: CLUSTER_DENSITY_METHOD, fit_cuts: (values) => kdi_valley_breaks(values), cut_comparison: cut_is_at_or_below },
  { method_name: CLUSTER_DEGREE_METHOD, fit_cuts: (values) => contiguous_log_count_jenks_breaks(values), cut_comparison: cut_is_below },
];

/** The name of the clustering of a number column by one method (old column_method_cluster). */
export function cluster_name(column_name: number_column, method_name: string): string {
  return [column_name, method_name, CLUSTER_NAME_SUFFIX].join(CLUSTER_NAME_SEPARATOR);
}

/** The names of the clusterings of a number column, one per method in method order (the two leaves of the old pair). */
export function cluster_pair_names(column_name: number_column): readonly string[] {
  return CLUSTER_METHODS.map((method) => cluster_name(column_name, method.method_name));
}

/** One clustering of a number column: its boundaries, ascending, and how a value is compared with them. */
export interface number_cluster {
  readonly name: string;
  readonly column_index: number;
  readonly cuts: Float64Array;
  readonly cut_comparison: cut_comparison;
}

/** An affinity item of a row: a category or a multi value, or the position of a number's cluster. */
export type affinity_key = string | number;

/** The cluster of a value in each clustering: its position counted in boundaries below it, or no key when the value is unknown. */
export function cluster_keys(clusters: readonly number_cluster[], value_of_column: (column_index: number) => number): readonly (readonly number[])[] {
  return clusters.map((cluster) => {
    const column_value = value_of_column(cluster.column_index);
    if (Number.isNaN(column_value)) {
      return [];
    }
    let cluster_position = 0;
    while (cluster_position < cluster.cuts.length && cluster.cut_comparison(number_at(cluster.cuts, cluster_position), column_value)) {
      cluster_position += 1;
    }
    return [cluster_position];
  });
}

/** The items a title has per affinity base, in base order (none when unknown): the one definition used to count and to score. */
export function row_keys(row: feature_row, clusters: readonly number_cluster[]): readonly (readonly affinity_key[])[] {
  const category_keys: readonly (readonly affinity_key[])[] = row.categories.map((category) => (category === null ? [] : [category]));
  return [...category_keys, ...row.multi_values, ...cluster_keys(clusters, (column_index) => number_at(row.numbers, column_index))];
}

/** The group of a title for popularity positions: its media type. */
export function media_group(row: feature_row): string {
  return row.categories[0] ?? MEDIA_GROUP_NONE;
}
