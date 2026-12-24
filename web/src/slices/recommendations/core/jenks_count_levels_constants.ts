/** A class is pure noise when its item-weighted variance sum stays within this many times its degrees of freedom (Cochran's Q, as in the old code). */
export const JENKS_NOISE_FACTOR = 1.5;
/** The fit goal counts as reached within this tolerance, so rounding error cannot add one more class. */
export const JENKS_FIT_TOLERANCE = 1e-12;
