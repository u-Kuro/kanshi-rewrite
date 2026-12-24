import { describe, expect, it } from 'vitest';
import { polyexp_density } from './polyexp_density';
import { number_at } from './number_access';
import { POLYEXP_DENSITY_FLOOR } from './polyexp_density_constants';
import { kernel_coefficient_at, POLYEXP_BANDWIDTH_SCALE, POLYEXP_BETAS, POLYEXP_FACTORIALS } from './polyexp_kernel';

/** The values below were produced by running the old readable code (old lines 709-748) in node. */
const RELATIVE_TOLERANCE = 1e-9;
const SCALE_PRECISION_DIGITS = 12;
const OLD_BANDWIDTH_SCALE = 0.26725955495001275;
const OLD_FACTORIALS = '1 1 2 6 24 120 720 5040 40320';
const OLD_BETAS = '0.1 0.1 0.05 0.016666666666666666 0.004166666666666667';
const OLD_COEFFICIENT_ROWS = [
  '0.1',
  '0.1 0.1',
  '0.05 0.1 0.05',
  '0.016666666666666666 0.05 0.05 0.016666666666666666',
  '0.004166666666666667 0.016666666666666666 0.025 0.016666666666666666 0.004166666666666667',
];
const GOLDEN_CASES = [
  {
    name: 'seven spread values, narrow bandwidth',
    bandwidth: 0.9,
    sorted_values: '0.5 1.2 1.2 2.9 3.4 5.1 8.8',
    points: '0.5 1.2 2 3.4 4 5.1 7 8.8',
    densities: '0.08112868832408889 0.08722071097414487 0.09217447997128582 0.092304582479918 0.08904465116721108 0.0795500928105927 0.05790651378683 0.03668816347030766',
  },
  {
    name: 'seven spread values, wide bandwidth',
    bandwidth: 2.5,
    sorted_values: '0.5 1.2 1.2 2.9 3.4 5.1 8.8',
    points: '0.5 1.2 2 3.4 4 5.1 7 8.8',
    densities: '0.038341199747413915 0.03876641993789984 0.03914467308591216 0.03954316738021722 0.03958926999176126 0.03941185402724009 0.03806484570687312 0.03542355615262193',
  },
  {
    name: 'a single value',
    bandwidth: 1,
    sorted_values: '3',
    points: '3',
    densities: '0.09999999999999976',
  },
  {
    name: 'two values far apart, underflowing decay',
    bandwidth: 0.01,
    sorted_values: '0 20',
    points: '0 5 10 15 20',
    densities: '5 9.35145360457975e-208 0 0 5.0014495849609375',
  },
  {
    name: 'a point below the first value',
    bandwidth: 1,
    sorted_values: '1 2 3',
    points: '0.5',
    densities: '1e-300',
  },
  {
    name: 'twenty evenly spaced values',
    bandwidth: 0.8,
    sorted_values: '0 0.37 0.74 1.1099999999999999 1.48 1.85 2.2199999999999998 2.59 2.96 3.33 3.7 4.07 4.4399999999999995 4.81 5.18 5.55 5.92 6.29 6.66 7.03',
    points: '0 0.87875 1.7575 2.63625 3.515 4.39375 5.2725 6.15125 7.03',
    densities: '0.06957827317483496 0.083246435897605 0.09528073533722264 0.10366238775507847 0.10666266282581027 0.10366238775507663 0.09528073533722603 0.08324643589760816 0.06957827317483378',
  },
];

function numbers_from_text(text: string): Float64Array {
  return Float64Array.from(text.split(' '), (text_value) => Number(text_value));
}

function expect_close_to_old(actual: Float64Array, expected: Float64Array): void {
  expect(actual.length).toBe(expected.length);
  for (const [index, expected_value] of expected.entries()) {
    const difference = Math.abs(number_at(actual, index) - expected_value);
    expect(difference).toBeLessThanOrEqual(RELATIVE_TOLERANCE * Math.abs(expected_value));
  }
}

describe('polyexp_density', () => {
  it.each(GOLDEN_CASES)('matches the old density: $name', (golden_case) => {
    const actual = polyexp_density(numbers_from_text(golden_case.sorted_values), numbers_from_text(golden_case.points), golden_case.bandwidth);
    expect_close_to_old(actual, numbers_from_text(golden_case.densities));
  });

  it('gives the floor for a point below every datum and for empty data', () => {
    const below_first = polyexp_density(numbers_from_text('1 2 3'), numbers_from_text('0.5'), 1);
    expect(number_at(below_first, 0)).toBe(POLYEXP_DENSITY_FLOOR);
    const without_data = polyexp_density(new Float64Array(0), numbers_from_text('1'), 1);
    expect(number_at(without_data, 0)).toBe(POLYEXP_DENSITY_FLOOR);
  });
});

describe('polyexp kernel tables', () => {
  it('keeps the old factorials and betas exactly', () => {
    expect(Array.from(POLYEXP_FACTORIALS)).toEqual(Array.from(numbers_from_text(OLD_FACTORIALS)));
    expect(Array.from(POLYEXP_BETAS)).toEqual(Array.from(numbers_from_text(OLD_BETAS)));
  });

  it('keeps the old beta-times-binomial coefficients of every order exactly', () => {
    for (const [order, row_text] of OLD_COEFFICIENT_ROWS.entries()) {
      for (const [lower_degree, expected_value] of numbers_from_text(row_text).entries()) {
        expect(kernel_coefficient_at(order, lower_degree)).toBe(expected_value);
      }
    }
  });

  it('keeps the old Gaussian-to-polyexp bandwidth scale', () => {
    expect(POLYEXP_BANDWIDTH_SCALE).toBeCloseTo(OLD_BANDWIDTH_SCALE, SCALE_PRECISION_DIGITS);
  });
});
