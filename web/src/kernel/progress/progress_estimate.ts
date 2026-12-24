export interface progress_snapshot {
  readonly now_milliseconds: number;
  readonly started_at_milliseconds: number;
  readonly total_units: number | null;
  readonly completed_units: number;
  readonly paused_milliseconds_total: number;
  readonly pause_ends_at_milliseconds: number;
}

/**
 * Remaining time = remaining units at the average pace of the active time so far (time spent
 * in rate-limit pauses is excluded from the pace) plus the part of the current pause still ahead.
 * Returns whole milliseconds, or null while no honest estimate exists.
 */
export function estimate_remaining_milliseconds(snapshot: progress_snapshot): number | null {
  if (snapshot.total_units === null) {
    return null;
  }
  const pending_pause_milliseconds = Math.max(0, snapshot.pause_ends_at_milliseconds - snapshot.now_milliseconds);
  const remaining_units = Math.max(0, snapshot.total_units - snapshot.completed_units);
  if (remaining_units === 0) {
    return Math.ceil(pending_pause_milliseconds);
  }
  const paused_so_far_milliseconds = snapshot.paused_milliseconds_total - pending_pause_milliseconds;
  const active_elapsed_milliseconds = snapshot.now_milliseconds - snapshot.started_at_milliseconds - paused_so_far_milliseconds;
  if (snapshot.completed_units === 0 || active_elapsed_milliseconds <= 0) {
    return null;
  }
  const milliseconds_per_unit = active_elapsed_milliseconds / snapshot.completed_units;
  return Math.ceil(remaining_units * milliseconds_per_unit + pending_pause_milliseconds);
}
