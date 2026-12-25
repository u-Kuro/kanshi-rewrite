import { AIRING_WINDOW_AGE_MILLISECONDS } from './airing_fetch_constants';
import type { stored_airing_row } from './airing_schedule_record';

/** True when no stored row was fetched recently, so also when nothing is stored. */
export function is_airing_window_stale(rows: readonly stored_airing_row[], now_ms: number): boolean {
  return rows.every((row) => now_ms - row.fetched_at_ms >= AIRING_WINDOW_AGE_MILLISECONDS);
}
