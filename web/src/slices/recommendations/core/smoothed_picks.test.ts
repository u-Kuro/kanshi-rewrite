import { describe, expect, it } from 'vitest';
import { smoothed_picks } from './smoothed_picks';
import type { smoothing_layout } from './smoothed_picks';
import { SMOOTHING_KERNEL, SMOOTHING_KERNEL_HALF_WIDTH } from './smoothed_picks_constants';
import { number_at } from './number_access';

const PRECISION = 12;
const BOTH_SIDES = 2;
/** exp(-0.5 * (1 / 5) ** 2): the weight of a bin one step away, worked out by hand for a kernel 5 bins wide. */
const ONE_BIN_EXPONENT = -0.02;
const THREE_QUARTERS = 0.75;
const FIRST_BIN = 0;
const SECOND_BIN = 1;

function layout_of_groups(bins_of_groups: readonly (readonly number[])[]): smoothing_layout {
  const bin_of_row = Int32Array.from(bins_of_groups.flat());
  const media_rows = bins_of_groups.map((bins, group_position) => {
    const first_row = bins_of_groups.slice(0, group_position).flat().length;
    return bins.map((_, position) => first_row + position);
  });
  return { size: bin_of_row.length, media_rows, bin_of_row };
}

function expect_shares(actual: Float64Array, expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((share, row) => {
    expect(number_at(actual, row)).toBeCloseTo(share, PRECISION);
  });
}

/** The smoothed shares of two titles of one media group, in the given bins, when only the first title was picked. */
function pair_shares(first_bin: number, second_bin: number): Float64Array {
  return smoothed_picks(layout_of_groups([[first_bin, second_bin]]), Uint8Array.from([1, 0]));
}

/** What the two titles get when the pick of the first one leaks into the second with this kernel weight. */
function blended_pair(weight: number): readonly number[] {
  return [1 / (1 + weight), weight / (1 + weight)];
}

describe('smoothing kernel', () => {
  it('weighs 1 in the middle, falls off symmetrically and matches the hand-worked weight one bin away', () => {
    expect(SMOOTHING_KERNEL).toHaveLength(BOTH_SIDES * SMOOTHING_KERNEL_HALF_WIDTH + 1);
    expect(number_at(SMOOTHING_KERNEL, SMOOTHING_KERNEL_HALF_WIDTH)).toBe(1);
    expect(Array.from(SMOOTHING_KERNEL)).toEqual(Array.from(SMOOTHING_KERNEL).reverse());
    expect(number_at(SMOOTHING_KERNEL, SMOOTHING_KERNEL_HALF_WIDTH + 1)).toBeCloseTo(Math.exp(ONE_BIN_EXPONENT), PRECISION);
  });
});

describe('smoothed_picks', () => {
  it('gives titles of one bin their plain picked share', () => {
    const shares = smoothed_picks(layout_of_groups([[FIRST_BIN, FIRST_BIN, FIRST_BIN, FIRST_BIN]]), Uint8Array.from([1, 0, 1, 1]));
    expect_shares(shares, [THREE_QUARTERS, THREE_QUARTERS, THREE_QUARTERS, THREE_QUARTERS]);
  });

  it('blends neighbouring bins by the kernel weight', () => {
    expect_shares(pair_shares(FIRST_BIN, SECOND_BIN), blended_pair(Math.exp(ONE_BIN_EXPONENT)));
  });

  it('does not blend bins that lie beyond the kernel reach', () => {
    expect_shares(pair_shares(FIRST_BIN, SMOOTHING_KERNEL_HALF_WIDTH + 1), [1, 0]);
  });

  it('blends bins at exactly the kernel reach by the smallest kernel weight', () => {
    expect_shares(pair_shares(FIRST_BIN, SMOOTHING_KERNEL_HALF_WIDTH), blended_pair(number_at(SMOOTHING_KERNEL, 0)));
  });

  it('keeps media groups apart', () => {
    expect_shares(smoothed_picks(layout_of_groups([[FIRST_BIN, FIRST_BIN], [FIRST_BIN, FIRST_BIN]]), Uint8Array.from([1, 1, 0, 0])), [1, 1, 0, 0]);
  });
});
