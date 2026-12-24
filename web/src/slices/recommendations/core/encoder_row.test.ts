import { band_affinities } from './encoder_items_test_support';
import type { band_affinity_source, item_code_source } from './encoder_items';
import type { affinity_key } from './cluster_keys';
import { build_layout, collect_vocabularies } from './encoder_layout';
import type { base_vocabulary, encoder_layout } from './encoder_layout';
import { build_encoder_row_context, encode_row, evaluate_formula } from './encoder_row';
import { NUMBER_COLUMNS } from './feature_constants';
import { AFFINITY_GROUPS, AFFINITY_NAME_SUFFIX, FEATURE_NAME_SEPARATOR, OVERALL_GROUP_NAME } from './feature_encoder_constants';
import { TAG_RANK_HIGH, TAG_RANK_LOW, row_of } from './feature_row_test_support';
import { number_at } from './number_access';
import type { feature_row } from './feature_row';
import type { combination_statistic } from './stat_combination_constants';
import { COMBINATION_STATISTICS } from './stat_combination_constants';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { describe, expect, it } from 'vitest';

const TOLERANCE = 1e-9;
const TAG_MEDIAN_RANK = 50;
const NEUTRAL_AFFINITY = 0.5;
const FORMAT_AFFINITY = 0.6;
const ACTION_AFFINITY = 0.2;
const DRAMA_AFFINITY = 0.8;
const STRONG_TAG_AFFINITY = 0.9;
const WEAK_TAG_AFFINITY = 0.1;
// The default test title has two sequel edges and one side story edge (relation types sequel, sequel, side story).
const SEQUEL_EDGES = 2;
const SIDE_STORY_EDGES = 1;
const FULL_ROW = row_of({});
const BARE_ROW = row_of({ genres: [], relation_types: [] });
const ORIGIN_GROUP: keyof typeof AFFINITY_GROUPS = 'origin';
const LENGTH_GROUP: keyof typeof AFFINITY_GROUPS = 'length';
const NEUTRAL_STATISTICS = [NEUTRAL_AFFINITY, NEUTRAL_AFFINITY, NEUTRAL_AFFINITY];
const UNKNOWN_STATISTICS = [Number.NaN, Number.NaN, Number.NaN];
const BLOCK_BASES = [ALGORITHM_FEATURES.format, ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags, ALGORITHM_FEATURES.relations];
const STATISTIC_BASES = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags];
// The tags: Mecha has rank 90, above the median 50 (strong band), Space has rank 47 (weak band); both items have the same value per band.
const SPECIFIC_VALUES = new Map<string, band_affinity_source>([
  [ALGORITHM_FEATURES.format, band_affinities([FORMAT_AFFINITY], [FORMAT_AFFINITY])],
  [ALGORITHM_FEATURES.genres, band_affinities([ACTION_AFFINITY, DRAMA_AFFINITY], [ACTION_AFFINITY, DRAMA_AFFINITY])],
  [ALGORITHM_FEATURES.tags, band_affinities([STRONG_TAG_AFFINITY, STRONG_TAG_AFFINITY], [WEAK_TAG_AFFINITY, WEAK_TAG_AFFINITY])],
]);

function expect_close(computed: readonly number[], expected_numbers: readonly number[]): void {
  const differences = computed.map((computed_number, position) => Math.abs(computed_number - number_at(expected_numbers, position)));
  expect(computed).toHaveLength(expected_numbers.length);
  expect(Math.max(...differences)).toBeLessThan(TOLERANCE);
}

function entries_of(vocabulary: base_vocabulary): item_code_source {
  const banded = vocabulary.base_name === ALGORITHM_FEATURES.tags;
  return {
    item_codes: new Map([...vocabulary.keys].map((key, code): [affinity_key, number] => [key, code])),
    median_rank_of_item_code: banded ? new Float64Array(vocabulary.keys.size).fill(TAG_MEDIAN_RANK) : null,
  };
}

function neutral_values(vocabulary: base_vocabulary): band_affinity_source {
  const neutral_band = new Array<number>(vocabulary.keys.size).fill(NEUTRAL_AFFINITY);
  return band_affinities(neutral_band, neutral_band);
}

interface encoded_rows {
  readonly layout: encoder_layout;
  readonly full: Float64Array;
  readonly bare: Float64Array;
}

/** Encodes the full and the bare title into zeroed targets, so a slot that is never written shows as 0. */
function encode_both(fixed_values: ReadonlyMap<string, band_affinity_source>): encoded_rows {
  const vocabularies = collect_vocabularies([FULL_ROW, BARE_ROW], []);
  const layout = build_layout(vocabularies);
  const context = build_encoder_row_context(
    layout,
    [],
    vocabularies.map(entries_of),
    vocabularies.map((vocabulary) => fixed_values.get(vocabulary.base_name) ?? neutral_values(vocabulary)),
  );
  const encode_alone = (row: feature_row): Float64Array => {
    const target = new Float64Array(layout.feature_names.length);
    encode_row(context, row, target);
    return target;
  };
  return { layout, full: encode_alone(FULL_ROW), bare: encode_alone(BARE_ROW) };
}

function column_of(layout: encoder_layout, owner: string, statistic?: combination_statistic): number {
  const name_parts = statistic === undefined ? [owner, AFFINITY_NAME_SUFFIX] : [owner, statistic, AFFINITY_NAME_SUFFIX];
  return layout.feature_names.indexOf(name_parts.join(FEATURE_NAME_SEPARATOR));
}

function statistics_of(layout: encoder_layout, encoded: Float64Array, owner: string): readonly number[] {
  return Array.from(COMBINATION_STATISTICS, (statistic) => number_at(encoded, column_of(layout, owner, statistic)));
}

/** The value columns of each base in BLOCK_BASES. */
function blocks_of(layout: encoder_layout, encoded: Float64Array): readonly (readonly number[])[] {
  return BLOCK_BASES.map((base_name) => {
    const block = layout.blocks[layout.bases.indexOf(base_name)];
    return block === null || block === undefined ? [] : Array.from(encoded.slice(block.offset, block.offset + block.positions.size));
  });
}

/** The format affinity, then the mean, min and max of each base in STATISTIC_BASES. */
function affinities_of(layout: encoder_layout, encoded: Float64Array): readonly number[] {
  const format_affinity = number_at(encoded, column_of(layout, ALGORITHM_FEATURES.format));
  return [format_affinity, ...STATISTIC_BASES.flatMap((base_name) => statistics_of(layout, encoded, base_name))];
}

describe('encode_row value columns', () => {
  const { layout, full, bare } = encode_both(SPECIFIC_VALUES);

  it('copies the number columns first', () => {
    expect(Array.from(full.slice(0, NUMBER_COLUMNS.length))).toEqual(Array.from(FULL_ROW.numbers));
  });

  it('writes 1 for each category or genre the title has, its rank for a tag and its edge count for a relation type', () => {
    expect(blocks_of(layout, full)).toEqual([[1], [1, 1], [TAG_RANK_HIGH, TAG_RANK_LOW], [SEQUEL_EDGES, SIDE_STORY_EDGES]]);
  });

  it('leaves the block of a title with no genre missing but counts 0 for a title with no relation', () => {
    expect(blocks_of(layout, bare)).toEqual([[1], [Number.NaN, Number.NaN], [TAG_RANK_HIGH, TAG_RANK_LOW], [0, 0]]);
  });
});

describe('encode_row affinities', () => {
  const { full, bare, layout } = encode_both(SPECIFIC_VALUES);

  it('gives a single value base its affinity and a multi value base the mean, min and max of its items, each tag in its band', () => {
    expect(affinities_of(layout, full)).toEqual([
      FORMAT_AFFINITY,
      ...[NEUTRAL_AFFINITY, ACTION_AFFINITY, DRAMA_AFFINITY],
      ...[NEUTRAL_AFFINITY, WEAK_TAG_AFFINITY, STRONG_TAG_AFFINITY],
    ]);
  });

  it('gives a base without items no affinity', () => {
    expect(affinities_of(layout, bare)).toEqual([FORMAT_AFFINITY, ...UNKNOWN_STATISTICS, NEUTRAL_AFFINITY, WEAK_TAG_AFFINITY, STRONG_TAG_AFFINITY]);
  });
});

describe('encode_row groups and overall', () => {
  const { layout, full } = encode_both(new Map());

  it('gives a group of equal affinities that value and the overall affinity the same', () => {
    expect([ORIGIN_GROUP, OVERALL_GROUP_NAME].flatMap((owner) => statistics_of(layout, full, owner))).toEqual([...NEUTRAL_STATISTICS, ...NEUTRAL_STATISTICS]);
  });

  it('gives a group of clusterings that the pool does not have no affinity', () => {
    expect(statistics_of(layout, full, LENGTH_GROUP)).toEqual(UNKNOWN_STATISTICS);
  });

  it('throws when a base of the layout has no pairs or values', () => {
    const layout_of_title = build_layout(collect_vocabularies([FULL_ROW], []));
    expect(() => build_encoder_row_context(layout_of_title, [], [], [])).toThrow();
  });
});

describe('evaluate_formula', () => {
  const FIRST_BASE = 'first base';
  const SECOND_BASE = 'second base';
  const THIRD_BASE = 'third base';
  const MISSING_BASE = 'missing base';
  const FIRST_MEAN = 0.2;
  const FIRST_MIN = 0.1;
  const FIRST_MAX = 0.3;
  const SECOND_VALUE = 0.4;
  const THIRD_MEAN = 0.6;
  const THIRD_MIN = 0.5;
  const THIRD_MAX = 0.7;
  // The mean of 0.2 and the second-third list (0.4 and 0.6 give 0.5) is 0.35; the min of 0.1 and (0.4, 0.5 give 0.4) is 0.1; the max of 0.3 and (0.4, 0.7 give 0.7) is 0.7.
  const MEAN_OF_NESTED_FORMULA = 0.35;
  const AFFINITIES = new Map<string, readonly number[]>([
    [FIRST_BASE, [FIRST_MEAN, FIRST_MIN, FIRST_MAX]],
    [SECOND_BASE, [SECOND_VALUE, SECOND_VALUE, SECOND_VALUE]],
    [THIRD_BASE, [THIRD_MEAN, THIRD_MIN, THIRD_MAX]],
  ]);

  it('combines a nested list statistic by statistic', () => {
    const nested = [FIRST_BASE, [SECOND_BASE, THIRD_BASE]];
    const evaluated = Array.from(COMBINATION_STATISTICS, (statistic) => evaluate_formula(nested, AFFINITIES, statistic));
    expect_close(evaluated, [MEAN_OF_NESTED_FORMULA, FIRST_MIN, THIRD_MAX]);
  });

  it('skips a base that has no affinity and gives NaN when none is left', () => {
    const [mean_statistic] = COMBINATION_STATISTICS;
    expect_close([evaluate_formula([FIRST_BASE, MISSING_BASE], AFFINITIES, mean_statistic)], [FIRST_MEAN]);
    expect(evaluate_formula(MISSING_BASE, AFFINITIES, mean_statistic)).toBeNaN();
  });
});
