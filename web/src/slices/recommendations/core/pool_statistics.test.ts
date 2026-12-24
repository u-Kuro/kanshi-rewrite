import { describe, expect, it } from 'vitest';
import { CLUSTER_METHODS } from './cluster_keys';
import { MEDIA_TYPE_ANIME, MEDIA_TYPE_MANGA, NUMBER_COLUMNS } from './feature_constants';
import type { feature_media, feature_tag } from './feature_media';
import { build_feature_row } from './feature_row';
import { DECIMAL_SEASON_YEAR, GENRE_ACTION, GENRE_DRAMA, TAG_MECHA, TAG_SPACE, media_with } from './feature_row_test_support';
import { number_at } from './number_access';
import { fit_pool_statistics } from './pool_statistics';
import type { pool_statistics, pool_work_reporter, pool_work_stage } from './pool_statistics';
import {
  AFFINITY_COLUMNS,
  BANDED_COLUMN,
  POOL_WORK_STAGE_CLUSTERS,
  POOL_WORK_STAGE_KEYS,
  POOL_WORK_STAGE_ROWS,
  PROGRESS_ROW_INTERVAL,
} from './pool_statistics_constants';

const POOL_SIZE = 50;
const FIRST_MEDIA_ID = 5000;
const MEDIA_ID_STEP = 13;
const MANGA_EVERY = 5;
const LOW_POPULARITY_COUNT = 25;
const LOW_POPULARITY_START = 100;
const LOW_POPULARITY_STEP = 3;
const HIGH_POPULARITY_START = 6000;
const HIGH_POPULARITY_STEP = 5;
const UNKNOWN_POPULARITY_EVERY = 11;
const UNKNOWN_POPULARITY_REMAINDER = 10;
const SCORE_START = 50;
const SCORE_SPREAD = 40;
const TAG_RANK_START = 40;
const TAG_RANK_SPREAD = 50;
const TAGGED_EVERY = 3;
const DRAMA_EVERY = 2;
const FIRST_BASE = 0;
const MANGA_COUNT = POOL_SIZE / MANGA_EVERY;
const ANIME_COUNT = POOL_SIZE - MANGA_COUNT;

function popularity_at(position: number): number | null {
  if (position % UNKNOWN_POPULARITY_EVERY === UNKNOWN_POPULARITY_REMAINDER) {
    return null;
  }
  return position < LOW_POPULARITY_COUNT ? LOW_POPULARITY_START + position * LOW_POPULARITY_STEP : HIGH_POPULARITY_START + position * HIGH_POPULARITY_STEP;
}

function tags_at(position: number): feature_tag[] {
  const rank = TAG_RANK_START + (position % TAG_RANK_SPREAD);
  const tag_kind = position % TAGGED_EVERY;
  if (tag_kind === 0) {
    return [
      { name: TAG_MECHA, rank },
      { name: TAG_SPACE, rank: rank + 1 },
    ];
  }
  return tag_kind === 1 ? [{ name: TAG_SPACE, rank }] : [];
}

function media_at(position: number): feature_media {
  return media_with({
    media_id: FIRST_MEDIA_ID - position * MEDIA_ID_STEP,
    media_type: position % MANGA_EVERY === 0 ? MEDIA_TYPE_MANGA : MEDIA_TYPE_ANIME,
    popularity: popularity_at(position),
    weighted_score: SCORE_START + (position % SCORE_SPREAD),
    genres: position % DRAMA_EVERY === 0 ? [GENRE_ACTION] : [GENRE_ACTION, GENRE_DRAMA],
    tags: tags_at(position),
  });
}

function pool_of(size: number): readonly feature_media[] {
  return Array.from({ length: size }, (_unused, position) => media_at(position));
}

function fit_of(pool: readonly feature_media[], on_work?: pool_work_reporter): pool_statistics {
  return fit_pool_statistics(pool, (media) => build_feature_row(media, DECIMAL_SEASON_YEAR), on_work);
}

function ascending(values: readonly number[]): number[] {
  return [...values].sort((low, high) => low - high);
}

function reports_of(pool: readonly feature_media[]): readonly (readonly [pool_work_stage, number])[] {
  const reports: (readonly [pool_work_stage, number])[] = [];
  fit_of(pool, (stage, fraction) => {
    reports.push([stage, fraction]);
  });
  return reports;
}

function fractions_of(reports: readonly (readonly [pool_work_stage, number])[], stage: pool_work_stage): number[] {
  return reports.flatMap(([report_stage, fraction]) => (report_stage === stage ? [fraction] : []));
}

const POOL = pool_of(POOL_SIZE);
const STATS = fit_of(POOL);
const POOL_BY_ROW = [...POOL].sort((left, right) => left.media_id - right.media_id);
const NUMBERS_BY_ROW = POOL_BY_ROW.map((media) => build_feature_row(media, DECIMAL_SEASON_YEAR).numbers);

function rank_key_of_row(row_position: number): number {
  return -(POOL_BY_ROW[row_position]?.popularity ?? Number.NEGATIVE_INFINITY);
}

function known_values_of(column_index: number): Float64Array {
  return Float64Array.from(NUMBERS_BY_ROW, (numbers) => number_at(numbers, column_index)).filter((candidate_number) => !Number.isNaN(candidate_number));
}

interface expected_cluster {
  readonly name: string;
  readonly column_index: number;
  readonly cuts: readonly number[];
}

const EXPECTED_CLUSTERS: readonly expected_cluster[] = NUMBER_COLUMNS.flatMap((column_name, column_index) => {
  const known_values = known_values_of(column_index);
  if (known_values.length === 0) {
    return [];
  }
  return CLUSTER_METHODS.map((method) => ({
    name: `${column_name}_${method.method_name}_cluster`,
    column_index,
    cuts: [...method.fit_cuts(known_values)],
  })).filter((cluster) => cluster.cuts.length > 0);
});

describe('fit_pool_statistics', () => {
  it('orders the rows by media id and maps every id to its row', () => {
    expect(STATS.size).toBe(POOL_SIZE);
    expect(STATS.row_of_media_id.size).toBe(POOL_SIZE);
    POOL_BY_ROW.forEach((media, row_position) => {
      expect(STATS.row_of_media_id.get(media.media_id)).toBe(row_position);
    });
  });

  it('groups the rows by media type in order of first appearance', () => {
    const types_of_groups = STATS.media_rows.map((rows) => rows.map((row_position) => POOL_BY_ROW[row_position]?.media_type));
    expect(types_of_groups.map((types) => [...new Set(types)])).toEqual([[MEDIA_TYPE_ANIME], [MEDIA_TYPE_MANGA]]);
    expect(STATS.media_rows.map((rows) => rows.length)).toEqual([ANIME_COUNT, MANGA_COUNT]);
    STATS.media_rows.forEach((rows) => {
      expect(rows).toEqual(ascending(rows));
    });
  });

  it('bins the rows of each media type by popularity with the unknown ones last', () => {
    STATS.media_rows.forEach((rows) => {
      const rows_by_rank = [...rows].sort((left_row, right_row) => rank_key_of_row(left_row) - rank_key_of_row(right_row));
      const bins = rows_by_rank.map((row_position) => number_at(STATS.bin_of_row, row_position));
      expect(bins).toEqual(ascending(bins));
      expect(new Set(bins).size).toBe(bins.length);
    });
  });

  it('collects the pairs of every affinity base and ranks only the banded one', () => {
    expect(STATS.entries_per_base).toHaveLength(AFFINITY_COLUMNS.length + STATS.clusters.length);
    const media_type_entries = STATS.entries_per_base[FIRST_BASE];
    expect(media_type_entries?.row_of_pair).toHaveLength(POOL_SIZE);
    expect([...(media_type_entries?.item_codes.keys() ?? [])]).toEqual([MEDIA_TYPE_ANIME, MEDIA_TYPE_MANGA]);
    AFFINITY_COLUMNS.forEach((column_name, base_position) => {
      expect(STATS.entries_per_base[base_position]?.is_strong_pair === null).toBe(column_name !== BANDED_COLUMN);
    });
    const tag_pair_count = POOL.reduce((sum, media) => sum + media.tags.length, 0);
    expect(STATS.entries_per_base[AFFINITY_COLUMNS.indexOf(BANDED_COLUMN)]?.row_of_pair).toHaveLength(tag_pair_count);
  });

  it('names a cluster after its column and method and leaves out the ones without a boundary', () => {
    expect(EXPECTED_CLUSTERS.length).toBeGreaterThan(0);
    expect(STATS.clusters.map(({ name, column_index, cuts }) => ({ name, column_index, cuts: [...cuts] }))).toEqual(EXPECTED_CLUSTERS);
    STATS.clusters.forEach(({ column_index }, cluster_position) => {
      expect(STATS.entries_per_base[AFFINITY_COLUMNS.length + cluster_position]?.row_of_pair).toHaveLength(known_values_of(column_index).length);
    });
  });

  it('keys every pair of a cluster by the number of boundaries below the value', () => {
    STATS.clusters.forEach((cluster, cluster_position) => {
      const entries = STATS.entries_per_base[AFFINITY_COLUMNS.length + cluster_position];
      const item_of_code = new Map([...(entries?.item_codes ?? [])].map(([affinity_item, code]) => [code, affinity_item] as const));
      const pair_keys = Array.from(entries?.item_code_of_pair ?? [], (code) => item_of_code.get(code));
      const expected_keys = Array.from(entries?.row_of_pair ?? [], (row_position) => {
        const value = number_at(NUMBERS_BY_ROW[row_position] ?? [], cluster.column_index);
        return cluster.cuts.filter((cut) => cluster.cut_comparison(cut, value)).length;
      });
      expect(pair_keys).toEqual(expected_keys);
    });
  });

  it('reports the rows, the cluster fits and the cluster keys', () => {
    const reports = reports_of(POOL);
    expect(fractions_of(reports, POOL_WORK_STAGE_ROWS)).toEqual([0]);
    expect(fractions_of(reports, POOL_WORK_STAGE_CLUSTERS)).toEqual(NUMBER_COLUMNS.map((_unused, column_index) => column_index / NUMBER_COLUMNS.length));
    expect(fractions_of(reports, POOL_WORK_STAGE_KEYS)).toEqual([0]);
  });

  it('reports the rows again after every interval', () => {
    const fractions = fractions_of(reports_of(pool_of(PROGRESS_ROW_INTERVAL + 1)), POOL_WORK_STAGE_ROWS);
    expect(fractions).toEqual([0, PROGRESS_ROW_INTERVAL / (PROGRESS_ROW_INTERVAL + 1)]);
  });

  it('fits an empty pool', () => {
    const empty = fit_of([]);
    expect(empty.size).toBe(0);
    expect(empty.clusters).toEqual([]);
    expect(empty.media_rows).toEqual([]);
    expect(empty.bin_of_row).toHaveLength(0);
    expect(empty.entries_per_base).toHaveLength(AFFINITY_COLUMNS.length);
    expect(empty.entries_per_base.map((entries) => entries.row_of_pair.length)).toEqual(AFFINITY_COLUMNS.map(() => 0));
  });
});
