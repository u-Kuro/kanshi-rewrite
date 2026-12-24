import { describe, expect, it } from 'vitest';
import { distinct_value_counts } from './distinct_value_counts';
import { DISTINCT_VALUES_EMPTY_MESSAGE, DISTINCT_VALUES_NOT_A_NUMBER_MESSAGE } from './distinct_value_counts_constants';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable code (old lines 959-995) in node on the same inputs. */
interface golden_counts_case {
  readonly name: string;
  readonly values: string;
  readonly distinct_values: string;
  readonly counts: string;
}

const GOLDEN_CASES: readonly golden_counts_case[] = [
  {
    name: 'all different values',
    values: '5 3 9 1 7',
    distinct_values: '1 3 5 7 9',
    counts: '1 1 1 1 1',
  },
  {
    name: 'repeated values in any order',
    values: '2 7 2 2 9 7 4',
    distinct_values: '2 4 7 9',
    counts: '3 1 2 1',
  },
  {
    name: 'one value only',
    values: '4',
    distinct_values: '4',
    counts: '1',
  },
  {
    name: 'all equal',
    values: '6 6 6 6',
    distinct_values: '6',
    counts: '4',
  },
  {
    name: 'negative, fractional and infinite values',
    values: '-2.5 3 -2.5 Infinity 0.1 -Infinity 3 3',
    distinct_values: '-Infinity -2.5 0.1 3 Infinity',
    counts: '1 2 1 3 1',
  },
  {
    name: 'whole numbers with a few frequent ones',
    values: '1 1 1 1 2 2 3 4 4 4 4 4 4 5 20 20 21 100',
    distinct_values: '1 2 3 4 5 20 21 100',
    counts: '4 2 1 6 1 2 1 1',
  },
];

describe('distinct_value_counts', () => {
  it.each(GOLDEN_CASES)('matches the old counts: $name', (old_case) => {
    const { values: found_values, counts: found_counts } = distinct_value_counts(parse_numbers(old_case.values));
    expect([Array.from(found_values), Array.from(found_counts)]).toEqual([
      parse_numbers(old_case.distinct_values),
      parse_numbers(old_case.counts),
    ]);
  });

  it('throws for no values and for NaN', () => {
    expect(() => distinct_value_counts([])).toThrow(DISTINCT_VALUES_EMPTY_MESSAGE);
    expect(() => distinct_value_counts(parse_numbers('1 NaN 2'))).toThrow(DISTINCT_VALUES_NOT_A_NUMBER_MESSAGE);
  });

  it('accepts a typed array and leaves the caller values untouched', () => {
    const typed_values = Float64Array.from(parse_numbers('3 1 2 1'));
    const result = distinct_value_counts(typed_values);
    expect(Array.from(typed_values)).toEqual(parse_numbers('3 1 2 1'));
    expect(Array.from(result.counts)).toEqual(parse_numbers('2 1 1'));
  });
});
