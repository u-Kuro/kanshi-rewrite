export const UPDATE_RUN_RESULT_KINDS = {
  completed: 'run_completed',
  cancelled: 'run_cancelled',
  failed: 'run_failed',
  already_running: 'run_already_active',
} as const;

/** One day between automatic runs: a first guess from the refresh policy, not measured. */
export const AUTOMATIC_UPDATE_MINIMUM_AGE_MILLISECONDS = 86_400_000;

/** Where the time of the last completed run is kept, and the layout of that record. */
export const UPDATE_HISTORY_STORAGE_KEY = 'kanshi.update_history';
export const UPDATE_HISTORY_FORMAT_VERSION = 1;

/** The Web Lock every tab and worker takes before an update run. */
export const UPDATE_LOCK_NAME = 'kanshi.update_run';

/** The progress tracker counts whole units, so one build stage is split into this many. */
export const PROGRESS_UNITS_PER_BUILD_STAGE = 100;
