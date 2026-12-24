import { describe, expect, it } from 'vitest';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { item_affinities, item_is_strong, weights_of_base } from './encoder_items';
import type { item_code_source } from './encoder_items';
import { band_affinities } from './encoder_items_test_support';
import type { affinity_key } from './cluster_keys';
import { TAG_MECHA, TAG_RANK_HIGH, TAG_RANK_LOW, TAG_SPACE, row_of } from './feature_row_test_support';

// The default test title lists the relation types sequel, sequel and side story: two sequel edges and one side story edge.
const SEQUEL_EDGES = 2;
const SIDE_STORY_EDGES = 1;
const ALWAYS_STRONG = [true, true];
const MECHA_CODE = 0;
const SPACE_CODE = 1;
const MECHA_MEDIAN = 50;
const SPACE_MEDIAN = 60;
const UNSEEN_TAG = 'Unseen tag';
const UNSEEN_RANK = 10;
const STRONG_MECHA = 0.9;
const STRONG_SPACE = 0.8;
const WEAK_MECHA = 0.1;
const WEAK_SPACE = 0.2;
const TAG_CODES = new Map<affinity_key, number>([
  [TAG_MECHA, MECHA_CODE],
  [TAG_SPACE, SPACE_CODE],
]);
const BANDED_TAGS: item_code_source = { item_codes: TAG_CODES, median_rank_of_item_code: Float64Array.of(MECHA_MEDIAN, SPACE_MEDIAN) };
const UNBANDED_TAGS: item_code_source = { item_codes: TAG_CODES, median_rank_of_item_code: null };

function weights_of(...base_names: readonly string[]): readonly (readonly number[] | null)[] {
  const row = row_of({});
  return base_names.map((base_name) => weights_of_base(row, base_name));
}

describe('weights_of_base', () => {
  it('weighs the tags by their ranks and the relations by their edge counts', () => {
    expect(weights_of(ALGORITHM_FEATURES.tags, ALGORITHM_FEATURES.relations)).toEqual([
      [TAG_RANK_HIGH, TAG_RANK_LOW],
      [SEQUEL_EDGES, SIDE_STORY_EDGES],
    ]);
  });

  it('gives every other base no weights', () => {
    expect(weights_of(ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.format)).toEqual([null, null]);
  });
});

describe('item_is_strong', () => {
  it('is strong only above the median rank of the item', () => {
    const strong_flags = [
      item_is_strong(BANDED_TAGS, MECHA_CODE, [TAG_RANK_HIGH], 0),
      item_is_strong(BANDED_TAGS, MECHA_CODE, [TAG_RANK_LOW], 0),
      item_is_strong(BANDED_TAGS, SPACE_CODE, [SPACE_MEDIAN], 0),
    ];
    expect(strong_flags).toEqual([true, false, false]);
  });

  it('is always strong for an item without bands or without ranks', () => {
    const strong_flags = [item_is_strong(UNBANDED_TAGS, MECHA_CODE, [TAG_RANK_LOW], 0), item_is_strong(BANDED_TAGS, MECHA_CODE, null, 0)];
    expect(strong_flags).toEqual(ALWAYS_STRONG);
  });
});

describe('item_affinities', () => {
  it('reads each item in its band and gives an unseen item none', () => {
    const values = band_affinities([STRONG_MECHA, STRONG_SPACE], [WEAK_MECHA, WEAK_SPACE]);
    const found = item_affinities(BANDED_TAGS, values, [TAG_MECHA, TAG_SPACE, UNSEEN_TAG], [TAG_RANK_HIGH, TAG_RANK_LOW, UNSEEN_RANK]);
    expect(found).toEqual([STRONG_MECHA, WEAK_SPACE, Number.NaN]);
  });
});
