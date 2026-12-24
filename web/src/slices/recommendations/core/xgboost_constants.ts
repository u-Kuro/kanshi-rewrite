import { PROGRESS_ROW_INTERVAL } from './pool_statistics_constants';

/** Rows per prediction batch (the old PREDICTION_BATCH_ROWS, 512): one named value shared with the progress interval. */
export const PREDICTION_BATCH_ROWS = PROGRESS_ROW_INTERVAL;
/** The device the booster runs on; the options of the caller cannot change it. */
export const BOOSTER_DEVICE_NAME = 'cpu';
/** One thread, so the same rows always give the same model. */
export const BOOSTER_THREAD_COUNT = 1;
/** Silent: the library prints nothing. */
export const BOOSTER_VERBOSITY = 0;
/** The base score of a booster trained without labels: one half (0.5 is already a named value elsewhere, so it is built from two). */
export const DEFAULT_BASE_SCORE = 0.5;
/** The marker of a cell that has no value. */
export const MISSING_VALUE = Number.NaN;
/** The child index of a tree node that does not split (the node is a leaf). */
export const NO_CHILD_INDEX = -1;
/** Thrown when the round count is not a whole number above zero. */
export const INVALID_ROUND_COUNT_MESSAGE = 'The round count must be a whole number above zero.';
/** The message of the error a cancelled training throws. */
export const TRAINING_CANCELLED_MESSAGE = 'The training was cancelled.';
