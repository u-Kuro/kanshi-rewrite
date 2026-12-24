/** The lowest a user score range may start: a score under it (but above zero) lowers the minimum, and no scores at all give it back (the old 0.1). */
export const LOWEST_SCORE_RANGE_MINIMUM = 0.1;
/** Scores up to this belong to the three point scale. */
export const SCORE_SCALE_THREE_MAXIMUM = 3;
/** Scores up to this belong to the five point scale. */
export const SCORE_SCALE_FIVE_MAXIMUM = 5;
/** Scores up to this belong to the ten point scale; with no scores at all the range ends here too. */
export const SCORE_SCALE_TEN_MAXIMUM = 10;
/** Every score above the ten point scale belongs to the hundred point scale. */
export const SCORE_SCALE_LARGEST_MAXIMUM = 100;
/** The scales from the smallest up; the first one that holds the highest score is the range maximum. */
export const SCORE_SCALE_MAXIMUMS: readonly number[] = [SCORE_SCALE_THREE_MAXIMUM, SCORE_SCALE_FIVE_MAXIMUM, SCORE_SCALE_TEN_MAXIMUM];
/** The range maximum when no usable score exists. */
export const DEFAULT_SCORE_RANGE_MAXIMUM = SCORE_SCALE_TEN_MAXIMUM;
/** A full error, as a percent. */
export const PERCENT_FULL = 100;
