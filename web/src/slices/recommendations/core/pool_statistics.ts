import { CLUSTER_METHODS, cluster_keys, cluster_name, media_group, row_keys } from './cluster_keys';
import type { number_cluster } from './cluster_keys';
import { NUMBER_COLUMNS } from './feature_constants';
import type { number_column } from './feature_constants';
import type { feature_media } from './feature_media';
import type { feature_row } from './feature_row';
import { number_at } from './number_access';
import { pair_entries_builder } from './pair_entries';
import type { pair_entries } from './pair_entries';
import { popularity_bins } from './popularity_bins';
import {
  AFFINITY_COLUMNS,
  BANDED_COLUMN,
  POOL_WORK_STAGE_CLUSTERS,
  POOL_WORK_STAGE_KEYS,
  POOL_WORK_STAGE_ROWS,
  POPULARITY_COLUMN,
  PROGRESS_ROW_INTERVAL,
} from './pool_statistics_constants';

/** The stage of the fit that a progress report belongs to. */
export type pool_work_stage = typeof POOL_WORK_STAGE_ROWS | typeof POOL_WORK_STAGE_CLUSTERS | typeof POOL_WORK_STAGE_KEYS;

/** Called with a stage and how far it is: from 0 up to, not including, 1. */
export type pool_work_reporter = (stage: pool_work_stage, fraction: number) => void;

/** What every title of the pool says, listed or not and in the order of its id (old fitPoolStats result). */
export interface pool_statistics {
  readonly size: number;
  /** The clusterings of the number columns that have at least one boundary. */
  readonly clusters: readonly number_cluster[];
  /** The row (position in id order) of each media id. */
  readonly row_of_media_id: ReadonlyMap<number, number>;
  /** The rows of each media group, groups in order of first appearance. */
  readonly media_rows: readonly (readonly number[])[];
  readonly bin_of_row: Int32Array;
  /** The pairs of every affinity base: the categories, then the multi values, then the clusters. */
  readonly entries_per_base: readonly pair_entries[];
}

interface number_column_values {
  readonly column_name: number_column;
  readonly values: Float64Array;
}

function ignore_work(): void {
  // no progress is wanted
}

function report_row_progress(on_work: pool_work_reporter, stage: pool_work_stage, row_position: number, size: number): void {
  if (row_position % PROGRESS_ROW_INTERVAL === 0) {
    on_work(stage, row_position / size);
  }
}

function store_row_numbers(columns: readonly number_column_values[], row_position: number, numbers: readonly number[]): void {
  numbers.forEach((value, column_index) => {
    columns[column_index]?.values.fill(value, row_position, row_position + 1);
  });
}

function value_in_column(columns: readonly number_column_values[], column_index: number, row_position: number): number {
  const column = columns[column_index];
  return column === undefined ? Number.NaN : number_at(column.values, row_position);
}

function add_group_row(rows_of_group: Map<string, number[]>, row: feature_row, row_position: number): void {
  const group = media_group(row);
  const group_rows = rows_of_group.get(group);
  if (group_rows === undefined) {
    rows_of_group.set(group, [row_position]);
    return;
  }
  group_rows.push(row_position);
}

/** A clustering that gives no boundary is left out. */
function fit_clusters(columns: readonly number_column_values[], on_work: pool_work_reporter): readonly number_cluster[] {
  const clusters: number_cluster[] = [];
  columns.forEach(({ column_name, values }, column_index) => {
    on_work(POOL_WORK_STAGE_CLUSTERS, column_index / columns.length);
    const known_values = values.filter((value) => !Number.isNaN(value));
    if (known_values.length === 0) {
      return;
    }
    for (const method of CLUSTER_METHODS) {
      const cuts = method.fit_cuts(known_values);
      if (cuts.length > 0) {
        clusters.push({ name: cluster_name(column_name, method.method_name), column_index, cuts, cut_comparison: method.cut_comparison });
      }
    }
  });
  return clusters;
}

function add_cluster_pairs(
  builders: readonly pair_entries_builder[],
  clusters: readonly number_cluster[],
  columns: readonly number_column_values[],
  row_position: number,
): void {
  cluster_keys(clusters, (column_index) => value_in_column(columns, column_index, row_position)).forEach((cluster_items, cluster_position) => {
    builders[cluster_position]?.add_row_pairs(row_position, cluster_items);
  });
}

/** Port of the old fitPoolStats: cluster boundaries, the pairs behind every affinity (one builder per base) and each title's popularity bin. build_row turns one title into its feature row. */
export function fit_pool_statistics(
  pool: readonly feature_media[],
  build_row: (media: feature_media) => feature_row,
  on_work: pool_work_reporter = ignore_work,
): pool_statistics {
  const size = pool.length;
  const popularity_values = new Float64Array(size);
  const columns: readonly number_column_values[] = NUMBER_COLUMNS.map((column_name) => ({
    column_name,
    values: column_name === POPULARITY_COLUMN ? popularity_values : new Float64Array(size),
  }));
  const row_of_media_id = new Map<number, number>();
  const rows_of_group = new Map<string, number[]>();
  const base_builders = AFFINITY_COLUMNS.map((column_name) => new pair_entries_builder(column_name === BANDED_COLUMN));
  // the id order of features.py: sums and ties never depend on the order of the export
  const ordered_pool = [...pool].sort((earlier, later) => earlier.media_id - later.media_id);
  ordered_pool.forEach((media, row_position) => {
    report_row_progress(on_work, POOL_WORK_STAGE_ROWS, row_position, size);
    const row = build_row(media);
    store_row_numbers(columns, row_position, row.numbers);
    row_of_media_id.set(row.media_id, row_position);
    add_group_row(rows_of_group, row, row_position);
    row_keys(row, []).forEach((affinity_items, base_position) => {
      base_builders[base_position]?.add_row_pairs(row_position, affinity_items, row.tag_weights);
    });
  });
  const clusters = fit_clusters(columns, on_work);
  const cluster_builders = clusters.map(() => new pair_entries_builder(false));
  for (let row_position = 0; row_position < size; row_position += 1) {
    report_row_progress(on_work, POOL_WORK_STAGE_KEYS, row_position, size);
    add_cluster_pairs(cluster_builders, clusters, columns, row_position);
  }
  const media_rows = [...rows_of_group.values()];
  return {
    size,
    clusters,
    row_of_media_id,
    media_rows,
    bin_of_row: popularity_bins(media_rows, popularity_values),
    entries_per_base: [...base_builders, ...cluster_builders].map((builder) => builder.finish()),
  };
}
