import { HOURS_PER_DAY, MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_SECOND, MINUTES_PER_HOUR } from '../../../kernel';

export const AIRING_REQUEST_KIND = 'airing_schedules';

/** The most rows AniList returns for one request (work/notes/airing_schedule.md). */
export const MAXIMUM_AIRING_ROWS_PER_REQUEST = 50;

export const AIRING_FETCH_KIND = { completed: 'airing_completed', failed: 'airing_failed' } as const;

export const AIRING_FAILURE_KIND = {
  request_failed: 'airing_request_failed',
  page_unusable: 'airing_page_unusable',
  /** A request brought nothing past the cursor, so asking again would loop. */
  cursor_stuck: 'airing_cursor_stuck',
} as const;

/** Stored rows older than this are asked for again when a view of them opens (D20). */
export const AIRING_WINDOW_AGE_MILLISECONDS = MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE;
/** How far ahead a window refresh asks: a week holds the next episode of every weekly series. */
const AIRING_WINDOW_DAY_COUNT = 7;
export const AIRING_WINDOW_AHEAD_SECONDS =
  (AIRING_WINDOW_DAY_COUNT * HOURS_PER_DAY * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE) / MILLISECONDS_PER_SECOND;
