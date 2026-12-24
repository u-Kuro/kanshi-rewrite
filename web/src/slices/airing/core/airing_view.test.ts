import { describe, expect, it } from 'vitest';
import { AIRING_VIEWS, select_airing_view_rows, type airing_view } from './airing_view';

const NOW_SECONDS = 1000;
const AIRED_SECONDS = 990;
const SOON_SECONDS = 1005;
const LATER_SECONDS = 1010;
const ROWS = [LATER_SECONDS, AIRED_SECONDS, NOW_SECONDS, SOON_SECONDS].map((airing_at_seconds) => ({
  schedule_id: airing_at_seconds,
  media_id: 1,
  episode: airing_at_seconds,
  airing_at_seconds,
  fetched_at_ms: 0,
  moved_from_seconds: null,
}));

function list_times(shown_view: airing_view): number[] {
  return select_airing_view_rows(ROWS, shown_view, NOW_SECONDS).map((row) => row.airing_at_seconds);
}

describe('the rows of an airing view', () => {
  it('lists what has aired, the current second included, newest first', () => {
    expect(list_times(AIRING_VIEWS.released)).toEqual([NOW_SECONDS, AIRED_SECONDS]);
  });

  it('lists what is still to come, soonest first', () => {
    expect(list_times(AIRING_VIEWS.schedules)).toEqual([SOON_SECONDS, LATER_SECONDS]);
  });
});
