import { LIMB_COUNT, STATE_BITS } from './seeded_random_generator_constants';

/**
 * The project holds every number once, so the two sizes of numpy's pairwise sum reuse constants that already carry the same value.
 * Up to this many values are added one by one (numpy's block of 128, the same number as the PCG64 state bits).
 */
export const PAIRWISE_BLOCK_SIZE = STATE_BITS;
/** A split point is rounded down to a multiple of this (numpy keeps eight partial sums, the same number as the 16-bit limbs of the state). */
export const PAIRWISE_SPLIT_MULTIPLE = LIMB_COUNT;
export const EVENLY_SPACED_COUNT_MESSAGE = 'Evenly spaced values need an integer count of at least two';
export const KNOWN_POINTS_MESSAGE = 'Interpolation needs at least one known point and equally many x and y values';
