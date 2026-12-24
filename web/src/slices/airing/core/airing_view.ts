import { compare_by_airing_time, type stored_airing_row } from './airing_schedule_record';

export const AIRING_VIEWS = { released: 'released', schedules: 'schedules' } as const;

export type airing_view = (typeof AIRING_VIEWS)[keyof typeof AIRING_VIEWS];

/** The released episodes newest first, or the coming ones soonest first. */
export function select_airing_view_rows(rows: readonly stored_airing_row[], shown_view: airing_view, now_seconds: number): readonly stored_airing_row[] {
  const is_released_view = shown_view === AIRING_VIEWS.released;
  const view_rows = rows.filter((row) => (row.airing_at_seconds <= now_seconds) === is_released_view).toSorted(compare_by_airing_time);
  return is_released_view ? view_rows.toReversed() : view_rows;
}
