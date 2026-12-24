import { describe, expect, it } from 'vitest';
import { combine_values } from './stat_combination';
import { COMBINATION_STATISTICS, STATISTIC_MAX, STATISTIC_MEAN, STATISTIC_MIN } from './stat_combination_constants';

const QUARTER = 0.25;
/** Four values that count (-1, 0, 1, 1: sum 1) and one NaN that does not. */
const MIXED_VALUES = [-1, Number.NaN, 0, 1, 1];

describe('combine_values', () => {
  it('takes the mean of the values that are not NaN', () => {
    expect(combine_values(MIXED_VALUES, STATISTIC_MEAN)).toBe(QUARTER);
  });

  it('takes the minimum of the values that are not NaN', () => {
    expect(combine_values(MIXED_VALUES, STATISTIC_MIN)).toBe(-1);
  });

  it('takes the maximum of the values that are not NaN', () => {
    expect(combine_values(MIXED_VALUES, STATISTIC_MAX)).toBe(1);
  });

  it('gives NaN for every statistic when no value is left', () => {
    for (const statistic of COMBINATION_STATISTICS) {
      expect(combine_values([Number.NaN], statistic)).toBeNaN();
      expect(combine_values([], statistic)).toBeNaN();
    }
  });
});
