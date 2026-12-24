import { MILLISECONDS_PER_MINUTE } from '../time/time_constants';

const OPENED_AGE_MINUTES = 10;
const VISIBLE_AGE_MINUTES = 360;

export const REFRESH_PRIORITY = { opened: 'opened', visible: 'visible' } as const;
/** How long an opened entry waits for others to join its request. */
export const REFRESH_OPENED_WINDOW_MILLISECONDS = 100;
/** How long cards must rest in view, with no scroll movement, before they are asked for. */
export const REFRESH_VISIBLE_DWELL_MILLISECONDS = 500;
/** AniList returns at most this many media per page. */
export const REFRESH_BATCH_IDS_MAX = 50;
export const REFRESH_OPENED_AGE_MILLISECONDS = OPENED_AGE_MINUTES * MILLISECONDS_PER_MINUTE;
export const REFRESH_VISIBLE_AGE_MILLISECONDS = VISIBLE_AGE_MINUTES * MILLISECONDS_PER_MINUTE;
/** A rate-limited answer blocks for a minute, so a failed entry is not asked for sooner. */
export const REFRESH_FAILURE_COOL_OFF_MILLISECONDS = MILLISECONDS_PER_MINUTE;
