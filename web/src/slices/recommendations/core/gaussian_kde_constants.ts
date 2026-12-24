/** The density is evaluated on this many evenly spaced grid points. */
export const KDE_GRID_POINT_COUNT = 1004;
export const KDE_LAST_GRID_INDEX = KDE_GRID_POINT_COUNT - 1;
/** The grid is covered in blocks of this many points; each block restarts the exponential recurrence from an exact value. */
export const KDE_BLOCK_SIZE = 32;
/** The grid reaches one thousandth beyond the smallest and the largest sample value. */
export const KDE_GRID_MARGIN = 0.001;
/** Up to this many bandwidths from the sample the recurrence stays accurate. */
export const KDE_RECURRENCE_LIMIT = 35;
/** Beyond this many bandwidths the kernel underflows to zero in double precision, so the block is skipped. */
export const KDE_UNDERFLOW_LIMIT = 39;
export const KDE_SPREAD_MESSAGE = 'x has a spread too small or too large to estimate a density';
/** The number of half turns in a full turn, for the Gaussian normaliser. */
export const PI_PER_TURN = 2;
