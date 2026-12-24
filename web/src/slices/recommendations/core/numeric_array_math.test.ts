import { describe, expect, it } from 'vitest';
import { evenly_spaced_values, pairwise_sum_of } from './numeric_array_math';
import { PAIRWISE_BLOCK_SIZE } from './numeric_array_math_constants';

/** Next to 1e16 an added 1 is lost (doubles there are 2 apart and ties round to even), so each total shows exactly how the values were grouped. */
const LARGE_VALUE = 1e16;
const SMALL_VALUE = 1;
const SECOND_BLOCK_EXTRA = 2;
const LONG_VALUE_COUNT = 200;
const SURVIVING_ONES_AFTER_ROUNDING_65 = 66;
const SURVIVING_ONES_AFTER_ROUNDING_100 = 104;
const SAMPLE_FIRST = 1.5;
const SAMPLE_SECOND = 2.5;
const SAMPLE_THIRD = 3;
const SAMPLE_TOTAL = 7;
const QUARTER = 0.25;
const HALF = 0.5;
const THREE_QUARTERS = 0.75;
const EVEN_FIRST = 2;
const EVEN_SECOND = 4;
const EVEN_THIRD = 6;
const EVEN_LAST = 8;
const FIVE_POINTS = 5;
const FOUR_POINTS = 4;
const THREE_POINTS = 3;
const AWKWARD_LAST_VALUE = 0.3;
const FRACTIONAL_COUNT = 2.5;
const INVALID_COUNTS: readonly number[] = [1, 0, -1, Number.NaN, FRACTIONAL_COUNT];

type pairwise_case = { readonly name: string; readonly value_count: number; readonly surviving_ones: number };
type spacing_case = {
  readonly name: string;
  readonly first_value: number;
  readonly last_value: number;
  readonly value_count: number;
  readonly expected_values: readonly number[];
};

const PAIRWISE_CASES: readonly pairwise_case[] = [
  { name: 'one block is added one by one, so every one is lost', value_count: PAIRWISE_BLOCK_SIZE, surviving_ones: 0 },
  {
    name: 'the split point 65 is rounded down to 64',
    value_count: PAIRWISE_BLOCK_SIZE + SECOND_BLOCK_EXTRA,
    surviving_ones: SURVIVING_ONES_AFTER_ROUNDING_65,
  },
  {
    name: 'the split point 100 is rounded down to 96',
    value_count: LONG_VALUE_COUNT,
    surviving_ones: SURVIVING_ONES_AFTER_ROUNDING_100,
  },
];

const SPACING_CASES: readonly spacing_case[] = [
  { name: 'quarters from zero to one', first_value: 0, last_value: 1, value_count: FIVE_POINTS, expected_values: [0, QUARTER, HALF, THREE_QUARTERS, 1] },
  {
    name: 'whole steps up',
    first_value: EVEN_FIRST,
    last_value: EVEN_LAST,
    value_count: FOUR_POINTS,
    expected_values: [EVEN_FIRST, EVEN_SECOND, EVEN_THIRD, EVEN_LAST],
  },
  { name: 'steps down', first_value: 1, last_value: 0, value_count: THREE_POINTS, expected_values: [1, HALF, 0] },
];

function large_value_then_ones(value_count: number): Float64Array {
  const values = new Float64Array(value_count).fill(SMALL_VALUE);
  values[0] = LARGE_VALUE;
  return values;
}

describe('pairwise_sum_of', () => {
  it('is zero for no values', () => {
    expect(pairwise_sum_of(new Float64Array(0))).toBe(0);
  });

  it('adds a few values exactly', () => {
    expect(pairwise_sum_of(new Float64Array([SAMPLE_FIRST, SAMPLE_SECOND, SAMPLE_THIRD]))).toBe(SAMPLE_TOTAL);
  });

  it.each(PAIRWISE_CASES)('groups the values like numpy: $name', ({ value_count, surviving_ones }) => {
    expect(pairwise_sum_of(large_value_then_ones(value_count))).toBe(LARGE_VALUE + surviving_ones);
  });
});

describe('evenly_spaced_values', () => {
  it.each(SPACING_CASES)('gives $name', ({ first_value, last_value, value_count, expected_values }) => {
    expect(Array.from(evenly_spaced_values(first_value, last_value, value_count))).toEqual(expected_values);
  });

  it('ends exactly on the last value even when the step is not exact', () => {
    expect(evenly_spaced_values(0, AWKWARD_LAST_VALUE, FOUR_POINTS).at(-1)).toBe(AWKWARD_LAST_VALUE);
  });

  it.each(INVALID_COUNTS)('rejects the count %f', (value_count) => {
    expect(() => evenly_spaced_values(0, 1, value_count)).toThrow(RangeError);
  });
});
