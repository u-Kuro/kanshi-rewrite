import { mean_or_zero } from './mean_or_zero';
import { describe, expect, test } from 'vitest';

const LOW_VALUE = 2;
const MIDDLE_VALUE = 4;
const HIGH_VALUE = 9;
const MEAN_OF_LOW_MIDDLE_HIGH = 5; // (2 + 4 + 9) / 3

describe('mean_or_zero', () => {
  test.each([
    { label: 'three values give their plain mean', values: [LOW_VALUE, MIDDLE_VALUE, HIGH_VALUE], expected: MEAN_OF_LOW_MIDDLE_HIGH },
    { label: 'a list without values gives zero', values: [], expected: 0 },
    { label: 'opposite values give zero', values: [-1, 1], expected: 0 },
    { label: 'a value that is not a number gives zero', values: [Number.NaN, 1], expected: 0 },
    { label: 'an infinite value stays infinite', values: [1, Number.POSITIVE_INFINITY], expected: Number.POSITIVE_INFINITY },
  ])('$label', ({ values, expected }) => {
    expect(mean_or_zero(values)).toBe(expected);
  });
});
