import { describe, expect, it } from 'vitest';
import { kdi_valley_breaks, type kdi_valley_break_options } from './kdi_valley_breaks';
import { number_at } from './number_access';
import { expect_close, parse_numbers } from './density_test_support';
import {
  KDI_MAXIMUM_FIT_COUNT_MESSAGE,
  KDI_VALUES_EMPTY_MESSAGE,
  KDI_VALUES_NOT_FINITE_MESSAGE,
} from './kdi_valley_breaks_constants';

/** The golden values below were produced by running the old readable code (old lines 567-913) in node on the same inputs. */
interface golden_break_case {
  readonly name: string;
  readonly values: string;
  readonly options: kdi_valley_break_options;
  readonly breaks: string;
}

const SEPARATED_GROUPS = '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3';
const WHOLE_NUMBERS = '1 1 2 2 2 3 8 8 9 9 9 10';
const CONSTANT_VALUES = '3 3 3 3';
const LOW_GROUP_CEILING = 1.3;
const HIGH_GROUP_FLOOR = 4.8;
const FRACTIONAL_FIT_COUNT = 1.5;
const GOLDEN_CASES: readonly golden_break_case[] = [
  {
    name: 'two separated groups of five and six',
    values: '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3',
    options: {},
    breaks: '3.0689716747649736',
  },
  {
    name: 'constant values',
    values: '3 3 3 3',
    options: {},
    breaks: '',
  },
  {
    name: 'whole numbers with automatic jitter',
    values: '1 1 2 2 2 3 8 8 9 9 9 10',
    options: {},
    breaks: '5.331868200400812',
  },
  {
    name: 'whole numbers without jitter',
    values: '1 1 2 2 2 3 8 8 9 9 9 10',
    options: { jitter: false },
    breaks: '5.327906496269911',
  },
  {
    name: 'whole numbers with another seed',
    values: '1 1 2 2 2 3 8 8 9 9 9 10',
    options: { seed: 5 },
    breaks: '5.263808318314956',
  },
  {
    name: 'a sampled fit of eight values',
    values: '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3 5.4',
    options: { maximum_fit_count: 8, seed: 7 },
    breaks: '2.9356954125246015',
  },
];

describe('kdi_valley_breaks', () => {
  it.each(GOLDEN_CASES)('agrees with the old code: $name', (golden_case) => {
    const breaks = kdi_valley_breaks(parse_numbers(golden_case.values), golden_case.options);
    const expected_breaks = parse_numbers(golden_case.breaks);
    expect(breaks).toHaveLength(expected_breaks.length);
    expected_breaks.forEach((expected_break, position) => {
      expect_close(number_at(breaks, position), expected_break);
    });
  });

  it('puts one break between two separated groups', () => {
    const breaks = kdi_valley_breaks(parse_numbers(SEPARATED_GROUPS));
    expect(breaks).toHaveLength(1);
    expect(number_at(breaks, 0)).toBeGreaterThan(LOW_GROUP_CEILING);
    expect(number_at(breaks, 0)).toBeLessThan(HIGH_GROUP_FLOOR);
  });

  it('gives no break for constant values', () => {
    expect(kdi_valley_breaks(parse_numbers(CONSTANT_VALUES))).toHaveLength(0);
  });

  it('leaves the values it was given untouched', () => {
    const given_values = Float64Array.from(parse_numbers(WHOLE_NUMBERS));
    const values_before = Array.from(given_values);
    kdi_valley_breaks(given_values);
    expect(Array.from(given_values)).toEqual(values_before);
  });

  it('throws for no values and for values that are not finite', () => {
    expect(() => kdi_valley_breaks([])).toThrow(KDI_VALUES_EMPTY_MESSAGE);
    expect(() => kdi_valley_breaks([1, Number.NaN])).toThrow(KDI_VALUES_NOT_FINITE_MESSAGE);
    expect(() => kdi_valley_breaks([Number.POSITIVE_INFINITY, 1])).toThrow(KDI_VALUES_NOT_FINITE_MESSAGE);
  });

  it('throws for a fit count that is not a positive integer', () => {
    const values = parse_numbers(SEPARATED_GROUPS);
    expect(() => kdi_valley_breaks(values, { maximum_fit_count: 0 })).toThrow(KDI_MAXIMUM_FIT_COUNT_MESSAGE);
    expect(() => kdi_valley_breaks(values, { maximum_fit_count: FRACTIONAL_FIT_COUNT })).toThrow(KDI_MAXIMUM_FIT_COUNT_MESSAGE);
  });
});
