import { describe, expect, it } from 'vitest';
import { pair_entries_builder } from './pair_entries';
import type { list_evidence } from './list_evidence';
import { item_values } from './item_values';
import { number_at } from './number_access';

const DECIMAL_PLACES = 9;
const TITLE_COUNT = 4;
const FIRST_ITEM = 'Bakumatsu';
const SECOND_ITEM = 'Curling';
const ITEM_OF_ROW = [FIRST_ITEM, FIRST_ITEM, SECOND_ITEM, SECOND_ITEM];
const SMALL_SHARE = 0.25;
const HALF_SHARE = 0.5;
const LARGE_SHARE = 0.75;
// Hand worked: the first item has 2 picks against 0.5 expected, the second 0 against 1.5; both prior counts are 0.5 (strength 1).
// The liked ratios are 5/3 and 1/3, the item values 10/13 and 2/17, written out as decimals.
const FIRST_ITEM_LIFT = 2;
const SECOND_ITEM_LIFT = 0.4;
const FIRST_ITEM_LIKED_RATIO = 1.6666666666666667;
const SECOND_ITEM_LIKED_RATIO = 0.3333333333333333;
const FIRST_ITEM_TASTE = 0.7692307692307693;
const SECOND_ITEM_TASTE = 0.11764705882352941;
const FIRST_ITEM_LIKED_TITLES = 2;
const WEAK_BAND_LIFT = 1;
const STRONG_BAND_LIFT = 1.5;

function expect_close(computed: Float64Array, expected_numbers: readonly number[]): void {
  expect(computed).toHaveLength(expected_numbers.length);
  expected_numbers.forEach((expected_number, position) => {
    expect(number_at(computed, position)).toBeCloseTo(expected_number, DECIMAL_PLACES);
  });
}

/** A list that fitted all four titles, with the given picked and liked titles and the pick share it led to expect per title. */
function evidence_of_titles(picked: readonly number[], liked: readonly number[], expected_pick_share: readonly number[]): list_evidence {
  return {
    picked: Uint8Array.from(picked),
    fitted: new Uint8Array(TITLE_COUNT).fill(1),
    high: Uint8Array.from(liked),
    expected_pick_share: Float64Array.from(expected_pick_share),
  };
}

function item_values_over(builder: pair_entries_builder, ...title_evidence: Parameters<typeof evidence_of_titles>): item_values {
  return new item_values(builder.finish(), evidence_of_titles(...title_evidence));
}

/** Two items of two titles each: the list picked and liked both titles of the first item and neither of the second. */
function two_item_values(): item_values {
  const builder = new pair_entries_builder(false);
  ITEM_OF_ROW.forEach((affinity_item, row) => {
    builder.add_row_pairs(row, [affinity_item]);
  });
  return item_values_over(builder, [1, 1, 0, 0], [1, 1, 0, 0], [SMALL_SHARE, SMALL_SHARE, LARGE_SHARE, LARGE_SHARE]);
}

/** One item over four titles with the ranks 1 to 4, so its two lower titles are weak pairs and its two upper titles strong pairs. */
function banded_item_values(): item_values {
  const builder = new pair_entries_builder(true);
  for (let row = 0; row < TITLE_COUNT; row += 1) {
    builder.add_row_pairs(row, [FIRST_ITEM], [row + 1]);
  }
  return item_values_over(builder, [1, 0, 1, 1], [1, 1, 1, 1], [HALF_SHARE, HALF_SHARE, HALF_SHARE, HALF_SHARE]);
}

describe('item_values', () => {
  it('takes the liked share of each item against the mean liked share of the prior', () => {
    expect_close(two_item_values().liked_ratio_of_item, [FIRST_ITEM_LIKED_RATIO, SECOND_ITEM_LIKED_RATIO]);
  });

  it('counts the titles of each item that the list scored high', () => {
    expect_close(two_item_values().liked_titles_of_item, [FIRST_ITEM_LIKED_TITLES, 0]);
  });

  it('takes the lift of an item from its picks and expected picks, both plus the lift prior', () => {
    expect_close(two_item_values().lift_of_band(true), [FIRST_ITEM_LIFT, SECOND_ITEM_LIFT]);
  });

  it('gives a base that is not banded the same lift in every band', () => {
    expect(two_item_values().lift_of_band(false)).toEqual(two_item_values().lift_of_band(true));
  });

  it('takes the item value from the lift and the liked share ratio', () => {
    expect_close(two_item_values().taste_of_band(true), [FIRST_ITEM_TASTE, SECOND_ITEM_TASTE]);
  });

  it('puts the item that was picked and liked more on top of the affinity scale', () => {
    expect_close(two_item_values().affinity_of_band(true), [1, 0]);
  });

  it('reads the weak and the strong pairs of a banded base apart', () => {
    const values = banded_item_values();
    expect_close(values.lift_of_band(false), [WEAK_BAND_LIFT]);
    expect_close(values.lift_of_band(true), [STRONG_BAND_LIFT]);
  });

  it('computes a band once and hands out the same numbers when asked again', () => {
    const values = two_item_values();
    expect(values.taste_of_band(null)).toBe(values.taste_of_band(null));
  });
});
