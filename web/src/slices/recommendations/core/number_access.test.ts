import { describe, expect, it } from 'vitest';
import { number_at } from './number_access';
import { INDEX_OUT_OF_RANGE_MESSAGE } from './seeded_random_generator_constants';

const SAMPLE_FIRST_VALUE = 3.5;
const SAMPLE_SECOND_VALUE = 7.25;
const SAMPLE_VALUES = new Float64Array([SAMPLE_FIRST_VALUE, SAMPLE_SECOND_VALUE]);
const OUT_OF_RANGE_INDEXES: readonly number[] = [-1, SAMPLE_VALUES.length];

describe('number_at', () => {
  it('reads the first and the last number', () => {
    expect(number_at(SAMPLE_VALUES, 0)).toBe(SAMPLE_FIRST_VALUE);
    expect(number_at(SAMPLE_VALUES, SAMPLE_VALUES.length - 1)).toBe(SAMPLE_SECOND_VALUE);
  });

  it.each(OUT_OF_RANGE_INDEXES)('throws a RangeError for index %i', (index) => {
    expect(() => number_at(SAMPLE_VALUES, index)).toThrow(RangeError);
  });

  it('names the problem in the message', () => {
    expect(() => number_at(SAMPLE_VALUES, SAMPLE_VALUES.length)).toThrow(INDEX_OUT_OF_RANGE_MESSAGE);
  });
});
