import { rank_group_affinities } from './affinity_ranking';
import type { group_affinity_ranking } from './affinity_ranking';
import { base_source_of } from './base_sources';
import type { base_lookup, base_source } from './base_sources';
import { cluster_name } from './cluster_keys';
import type { affinity_key, number_cluster } from './cluster_keys';
import { CLUSTER_DEGREE_METHOD, CLUSTER_DENSITY_METHOD } from './cluster_keys_constants';
import { NUMBER_COLUMNS } from './feature_constants';
import type { number_column } from './feature_constants';
import { number_range_labels } from './number_range_labels';
import { NUMBER_COLUMN_LABEL_DECIMAL_PLACES } from './number_range_labels_constants';
import { MISSING_RANGE_LABEL_MESSAGE } from './number_groups_constants';

/** The ranked group of one number column: the bins of its chosen clustering, and the label of every bin (by bin position). */
export interface number_group extends base_source {
  readonly group_name: number_column;
  readonly cluster_base_name: string;
  readonly range_labels: readonly string[];
}

const CLUSTER_METHOD_PREFERENCE = [CLUSTER_DENSITY_METHOD, CLUSTER_DEGREE_METHOD] as const;

/** The clustering that ranks a number column: the density one, the degree one only when the density one has no cut, none when neither has a cut (one bin has nothing to rank). */
export function ranked_cluster_of_column(column_name: number_column, clusters: readonly number_cluster[]): number_cluster | undefined {
  return CLUSTER_METHOD_PREFERENCE.map((method_name) => clusters.find((cluster) => cluster.name === cluster_name(column_name, method_name))).find(
    (cluster) => cluster !== undefined && cluster.cuts.length > 0,
  );
}

/** One group per number column that has a clustering with a cut, in column order. */
export function build_number_groups(clusters: readonly number_cluster[], lookup: base_lookup): readonly number_group[] {
  return NUMBER_COLUMNS.flatMap((column_name): readonly number_group[] => {
    const cluster = ranked_cluster_of_column(column_name, clusters);
    if (cluster === undefined) {
      return [];
    }
    return [
      {
        group_name: column_name,
        cluster_base_name: cluster.name,
        range_labels: number_range_labels(cluster.cuts, NUMBER_COLUMN_LABEL_DECIMAL_PLACES[column_name]),
        ...base_source_of(cluster.name, lookup),
      },
    ];
  });
}

export function range_label_of_bin(group: number_group, bin_position: affinity_key): string {
  const range_label = group.range_labels[Number(bin_position)];
  if (range_label === undefined) {
    throw new Error(MISSING_RANGE_LABEL_MESSAGE);
  }
  return range_label;
}

/** The ranking of a number group: the same values and order as a content group, with the bin position of every entry replaced by its range label. */
export function rank_number_group_affinities(
  group: number_group,
  max_score: number,
  does_contribute?: (item_key: affinity_key) => boolean,
): group_affinity_ranking {
  const ranking = rank_group_affinities(group, max_score, does_contribute);
  return {
    group_name: ranking.group_name,
    entries: ranking.entries.map((entry) => ({ ...entry, item_key: range_label_of_bin(group, entry.item_key) })),
  };
}
