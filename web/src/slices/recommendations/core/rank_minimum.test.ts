import { describe, expect, it } from 'vitest';
import { rank_minimum } from './rank_minimum';

const RANK_THIRD = 3;
const RANK_FOURTH = 4;

describe('rank_minimum', () => {
  it('ranks a value as 1 plus the number of smaller values, ties sharing their lowest rank', () => {
    expect(rank_minimum(Float64Array.from([1, -1, 0, -1]))).toEqual(Float64Array.from([RANK_FOURTH, 1, RANK_THIRD, 1]));
  });

  it('gives equal values the first rank', () => {
    expect(rank_minimum(Float64Array.from([0, 0, 0]))).toEqual(Float64Array.from([1, 1, 1]));
  });

  it('ranks an empty list as empty', () => {
    expect(rank_minimum(new Float64Array(0))).toEqual(new Float64Array(0));
  });

  it('leaves its input in place', () => {
    const values = Float64Array.from([1, -1, 0]);
    rank_minimum(values);
    expect(values).toEqual(Float64Array.from([1, -1, 0]));
  });
});
