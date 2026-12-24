import { KDI_HALF } from './kdi_transform_constants';

/** The old worker aimed to explain 98 percent of the variation in log counts unless told otherwise. */
export const JENKS_DEFAULT_TARGET = 0.98;
export const JENKS_TARGET_MESSAGE = 'target must be a number with 0 < target <= 1';
export const JENKS_NOT_FINITE_MESSAGE = 'values must be finite numbers to return boundaries';
export const JENKS_COUNT_MISSING_MESSAGE = 'a count has no frequency level';
/** Multiplying by one half gives exactly the same float as dividing by two, so midpoints match the old code bit for bit. */
export const MIDPOINT_HALF = KDI_HALF;
/** One step in the bit pattern of a float is one step to the next float of the same sign. */
export const FLOAT_BIT_PATTERN_STEP = 1n;
