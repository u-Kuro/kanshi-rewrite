import { describe, expect, test } from 'vitest';
import { infer_automatic_user_score_range } from './user_score_range';

const EXPECTED_FLOOR = 0.1;
const EXPECTED_DEFAULT_MAXIMUM = 10;
const DEFAULT_RANGE = { min: EXPECTED_FLOOR, max: EXPECTED_DEFAULT_MAXIMUM };
const TINY_SCORE = 0.05;
const SCORE_HIGH = 8;
const SCORE_MIDDLE = 5;
const SCALE_THREE = 3;
const JUST_ABOVE_THREE = 3.5;
const JUST_ABOVE_FIVE = 5.5;
const SCALE_TEN = 10;
const JUST_ABOVE_TEN = 10.5;
const SCORE_NINETY_FIVE = 95;
const SCORE_OUT_OF_RANGE = 250;
const SCALE_HUNDRED = 100;

describe('infer_automatic_user_score_range', () => {
  test.each([
    { label: 'no scores give the default range', scores: [], expected: DEFAULT_RANGE },
    {
      label: 'zero, negative, not a number and infinite scores are ignored',
      scores: [0, -SCORE_MIDDLE, Number.NaN, Number.POSITIVE_INFINITY],
      expected: DEFAULT_RANGE,
    },
    {
      label: 'equal scores keep the floor minimum',
      scores: [SCORE_HIGH, SCORE_HIGH, SCORE_HIGH],
      expected: DEFAULT_RANGE,
    },
    {
      label: 'a score under the floor lowers the minimum',
      scores: [TINY_SCORE, SCORE_HIGH],
      expected: { min: TINY_SCORE, max: EXPECTED_DEFAULT_MAXIMUM },
    },
  ])('$label', ({ scores, expected }) => {
    expect(infer_automatic_user_score_range(scores)).toEqual(expected);
  });

  test.each([
    { highest: SCALE_THREE, expected_maximum: SCALE_THREE },
    { highest: JUST_ABOVE_THREE, expected_maximum: SCORE_MIDDLE },
    { highest: SCORE_MIDDLE, expected_maximum: SCORE_MIDDLE },
    { highest: JUST_ABOVE_FIVE, expected_maximum: SCALE_TEN },
    { highest: SCALE_TEN, expected_maximum: SCALE_TEN },
    { highest: JUST_ABOVE_TEN, expected_maximum: SCALE_HUNDRED },
    { highest: SCORE_NINETY_FIVE, expected_maximum: SCALE_HUNDRED },
    { highest: SCORE_OUT_OF_RANGE, expected_maximum: SCALE_HUNDRED },
  ])('the highest score $highest gives the maximum $expected_maximum', ({ highest, expected_maximum }) => {
    expect(infer_automatic_user_score_range([highest])).toEqual({ min: EXPECTED_FLOOR, max: expected_maximum });
  });
});
