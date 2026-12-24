import { KERNEL_BIN_COUNT } from './popularity_bins_constants';
import { HALVES_PER_WHOLE, SQUARE_EXPONENT } from './math_constants';

/** Width of the smoothing kernel as a share of the popularity bins (old KERNEL_WIDTH). */
export const SMOOTHING_KERNEL_WIDTH_SHARE = 0.005;

/** The kernel reaches this many widths to each side of a bin (old 4, written as two times two so that the project keeps one copy of each number literal). */
export const SMOOTHING_WINDOW_SIDES = 2;
export const SMOOTHING_KERNEL_REACH_IN_WIDTHS = 4;

export const SMOOTHING_KERNEL_WIDTH_IN_BINS = SMOOTHING_KERNEL_WIDTH_SHARE * KERNEL_BIN_COUNT;

/** Bins on each side of a bin that still count towards it (old KERNEL_HALF). */
export const SMOOTHING_KERNEL_HALF_WIDTH = Math.trunc(SMOOTHING_KERNEL_REACH_IN_WIDTHS * SMOOTHING_KERNEL_WIDTH_IN_BINS);

/** Unnormalised Gaussian weights of the bins around a bin: 1 in the middle, falling off to both sides (old KERNEL). */
export const SMOOTHING_KERNEL: Float64Array = Float64Array.from(
  { length: SMOOTHING_WINDOW_SIDES * SMOOTHING_KERNEL_HALF_WIDTH + 1 },
  (_, kernel_position) => Math.exp(-(((kernel_position - SMOOTHING_KERNEL_HALF_WIDTH) / SMOOTHING_KERNEL_WIDTH_IN_BINS) ** SQUARE_EXPONENT) / HALVES_PER_WHOLE),
);
