import { describe, expect, it } from 'vitest';
import { parse_numbers } from './density_test_support';
import { number_at } from './number_access';
import { gaussian_kde } from './gaussian_kde';
import { density_valleys } from './density_valleys';

const TWO_GROUPS = '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3';
const UPPER_EDGE_OF_LOW_GROUP = 1.3;
const LOWER_EDGE_OF_HIGH_GROUP = 4.8;
const HAND_CASES = [
  { name: 'a single dip', curve: '3 1 2', valleys: '1' },
  { name: 'a flat bottom of odd length once at its middle', curve: '5 2 2 2 4', valleys: '2' },
  { name: 'a flat bottom of even length once at its lower middle', curve: '5 2 2 2 2 4', valleys: '2' },
  { name: 'two separate dips', curve: '4 1 3 1 4', valleys: '1 3' },
  { name: 'no valley on a rising curve', curve: '1 2 3 4', valleys: '' },
  { name: 'no valley when the bottom runs to the end', curve: '3 1 1 1', valleys: '' },
  { name: 'no valley at a peak between the ends', curve: '1 3 1', valleys: '' },
];

describe('density_valleys', () => {
  it.each(HAND_CASES)('finds $name', (hand_case) => {
    const curve_values = Float64Array.from(parse_numbers(hand_case.curve));
    expect(density_valleys(curve_values)).toEqual(parse_numbers(hand_case.valleys));
  });

  it('gives one valley between the modes of a two-group sample', () => {
    const result = gaussian_kde(Float64Array.from(parse_numbers(TWO_GROUPS)));
    const valley_indices = density_valleys(result.density_values);
    expect(valley_indices).toHaveLength(1);
    const valley_position = number_at(result.grid_points, number_at(valley_indices, 0));
    expect(valley_position).toBeGreaterThan(UPPER_EDGE_OF_LOW_GROUP);
    expect(valley_position).toBeLessThan(LOWER_EDGE_OF_HIGH_GROUP);
  });
});
