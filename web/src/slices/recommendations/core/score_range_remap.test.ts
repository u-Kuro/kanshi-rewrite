import { number_at } from './number_access';
import { SCORE_FLOOR } from './score_floor_constants';
import { remap_scores_to_score_range } from './score_range_remap';
import { describe, expect, test } from 'vitest';

const RANGE_MAXIMUM = 10;
const CLOSE_DIGITS = 10;

describe('remap_scores_to_score_range', () => {
  test.each([
    { label: 'scores inside the range stay as they are', first_in: 2, second_in: 5, third_in: 8, first_out: 2, second_out: 5, third_out: 8 },
    { label: 'scores below the floor are shifted up when the spread fits', first_in: -3, second_in: 1, third_in: 4, first_out: 0, second_out: 4, third_out: 7 },
    { label: 'scores above the maximum are shifted down when the spread fits', first_in: 8, second_in: 11, third_in: 14, first_out: 4, second_out: 7, third_out: RANGE_MAXIMUM },
    { label: 'a spread wider than the range is squeezed into it', first_in: 0, second_in: 50, third_in: 100, first_out: 0, second_out: 5, third_out: RANGE_MAXIMUM },
    { label: 'a NaN becomes the floor and the finite scores decide the change', first_in: Number.NaN, second_in: 2, third_in: 5, first_out: SCORE_FLOOR, second_out: 2, third_out: 5 },
    { label: 'infinite scores become the maximum or the floor and do not move the others', first_in: Number.POSITIVE_INFINITY, second_in: Number.NEGATIVE_INFINITY, third_in: 4, first_out: RANGE_MAXIMUM, second_out: SCORE_FLOOR, third_out: 4 },
    { label: 'with no finite score every score becomes the floor', first_in: Number.NaN, second_in: Number.NaN, third_in: Number.NaN, first_out: SCORE_FLOOR, second_out: SCORE_FLOOR, third_out: SCORE_FLOOR },
  ])('$label', ({ first_in, second_in, third_in, first_out, second_out, third_out }) => {
    const expected_scores = [first_out, second_out, third_out];
    const remapped = remap_scores_to_score_range([first_in, second_in, third_in], RANGE_MAXIMUM);
    expect(remapped).toHaveLength(expected_scores.length);
    for (const [index, remapped_score] of remapped.entries()) {
      expect(remapped_score).toBeCloseTo(number_at(expected_scores, index), CLOSE_DIGITS);
    }
  });

  test('an empty list stays empty', () => {
    expect(remap_scores_to_score_range([], RANGE_MAXIMUM)).toEqual([]);
  });

  test('a range maximum of zero clamps every score to zero', () => {
    const scores = [RANGE_MAXIMUM, RANGE_MAXIMUM + 1, RANGE_MAXIMUM + RANGE_MAXIMUM];
    expect(remap_scores_to_score_range(scores, 0)).toEqual([0, 0, 0]);
  });
});
