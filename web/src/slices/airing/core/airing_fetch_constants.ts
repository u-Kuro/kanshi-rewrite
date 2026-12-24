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
