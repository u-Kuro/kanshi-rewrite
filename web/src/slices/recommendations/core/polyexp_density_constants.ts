/** The highest power of the distance in the kernel. */
export const POLYEXP_HIGHEST_DEGREE = 4;
/** One term for each power 0 to 4 of the distance: five terms. */
export const POLYEXP_TERM_COUNT = POLYEXP_HIGHEST_DEGREE + 1;
/** Every kernel term is divided by its factorial and by this divisor, as in the old code. */
export const POLYEXP_BETA_DIVISOR = 10;
/** Densities that underflow or are not finite are replaced by this smallest usable value, as in the old code. */
export const POLYEXP_DENSITY_FLOOR = 1e-300;
/** Factorials are needed up to the sum of the two highest degrees (4 + 4), so nine entries from 0! to 8!. */
export const POLYEXP_FACTORIAL_COUNT = POLYEXP_TERM_COUNT + POLYEXP_TERM_COUNT - 1;
/** The degree of the root in the bandwidth scale. */
export const POLYEXP_BANDWIDTH_ROOT_DEGREE = 5;
/** The Gaussian-to-polyexp bandwidth scale is a fifth root. */
export const POLYEXP_BANDWIDTH_EXPONENT = 1 / POLYEXP_BANDWIDTH_ROOT_DEGREE;
/** The degrees 0 to 4 as an array, so loops over the terms share one header. */
export const POLYEXP_TERM_INDICES: readonly number[] = [...Array.from({ length: POLYEXP_TERM_COUNT }).keys()];
/** The kernel is symmetric, so an integral over it counts both sides. */
export const POLYEXP_KERNEL_SIDES = 2;
/** The order of the moment that is the variance. */
export const POLYEXP_VARIANCE_MOMENT_ORDER = 2;
/** The squared kernel decays twice as fast, which gives this base in the roughness sum. */
export const POLYEXP_ROUGHNESS_DECAY_BASE = 2;
/** The Gaussian roughness is one over this factor times the square root of pi. */
export const GAUSSIAN_ROUGHNESS_DIVISOR_FACTOR = 2;
/** The backward pass starts this far before the end: at the second to last datum. */
export const SECOND_LAST_OFFSET = 2;
