import { NEGLIGIBLE_NUMBER } from './negligible_number_constants';

/** The spread of the item rates never goes below this (old 1e-9), so that the prior strength stays finite. */
export const MOMENT_PRIOR_SPREAD_FLOOR = NEGLIGIBLE_NUMBER;

/** The prior strength, in pseudo counts, never goes below this (old 1e-3). */
export const MOMENT_PRIOR_STRENGTH_FLOOR = 1e-3;
