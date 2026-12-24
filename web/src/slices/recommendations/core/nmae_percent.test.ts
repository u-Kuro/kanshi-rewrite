import { describe, expect, test } from 'vitest';
import { calculate_nmae_percent } from './nmae_percent';
import type { user_score_range } from './user_score_range';

const SCORE_MIDDLE = 5;
const SCORE_HIGH = 8;
const SCORE_TOP = 10;
const ERROR_SMALL = 1;
const ERROR_LARGE = 2;
const HUGE_ERROR = 1000;
const PERCENT_MIXED = 15;
const PERCENT_SINGLE = 20;
const PERCENT_CEILING = 100;
const RANGE_TEN: user_score_range = { min: 0, max: SCORE_TOP };
const NO_WIDTH_RANGE: user_score_range = { min: SCORE_MIDDLE, max: SCORE_MIDDLE };
const REVERSED_RANGE: user_score_range = { min: SCORE_HIGH, max: SCORE_MIDDLE };
const NOT_A_NUMBER_RANGE: user_score_range = { min: Number.NaN, max: SCORE_TOP };
const DIGITS_OF_PRECISION = 9;

describe('calculate_nmae_percent', () => {
  test.each([
    { label: 'equal scores give zero', actual: [SCORE_MIDDLE, SCORE_HIGH], predicted: [SCORE_MIDDLE, SCORE_HIGH], expected: 0 },
    {
      label: 'errors of 1 and 2 on a range of 10 give 15 percent',
      actual: [SCORE_MIDDLE, SCORE_TOP],
      predicted: [SCORE_MIDDLE + ERROR_SMALL, SCORE_TOP - ERROR_LARGE],
      expected: PERCENT_MIXED,
    },
    {
      label: 'an unscored title and a missing prediction are skipped',
      actual: [0, SCORE_MIDDLE, SCORE_HIGH],
      predicted: [SCORE_TOP, Number.NaN, SCORE_HIGH - ERROR_LARGE],
      expected: PERCENT_SINGLE,
    },
    { label: 'a prediction list shorter than the scores skips the rest', actual: [SCORE_MIDDLE, SCORE_HIGH], predicted: [SCORE_MIDDLE], expected: 0 },
    { label: 'a huge error stays at the ceiling', actual: [SCORE_TOP], predicted: [-HUGE_ERROR], expected: PERCENT_CEILING },
  ])('$label', ({ actual, predicted, expected }) => {
    expect(calculate_nmae_percent(actual, predicted, RANGE_TEN)).toBeCloseTo(expected, DIGITS_OF_PRECISION);
  });

  test.each([
    // jscpd:ignore-start - different meaning: each row is its own test case
    { label: 'no pairs', actual: [], predicted: [], range: RANGE_TEN },
    { label: 'only unscored titles', actual: [0, 0], predicted: [1, SCORE_MIDDLE], range: RANGE_TEN },
    { label: 'a range without width', actual: [SCORE_HIGH], predicted: [SCORE_MIDDLE], range: NO_WIDTH_RANGE },
    { label: 'a reversed range', actual: [SCORE_HIGH], predicted: [SCORE_MIDDLE], range: REVERSED_RANGE },
    { label: 'a range that is not a number', actual: [SCORE_HIGH], predicted: [SCORE_MIDDLE], range: NOT_A_NUMBER_RANGE },
    // jscpd:ignore-end
  ])('$label give null', ({ actual, predicted, range }) => {
    expect(calculate_nmae_percent(actual, predicted, range)).toBeNull();
  });
});
