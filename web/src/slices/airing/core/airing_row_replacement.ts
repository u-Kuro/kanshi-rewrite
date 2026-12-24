import { MILLISECONDS_PER_SECOND } from '../../../kernel';
import type { airing_scope } from './airing_schedule_fetch';
import type { airing_schedule_record, stored_airing_row } from './airing_schedule_record';

/** What one completed fetch brought, for which scope and when. */
export interface airing_fetch_snapshot {
  readonly schedule_records: readonly airing_schedule_record[];
  readonly scope: airing_scope;
  readonly fetched_at_ms: number;
}

export interface airing_replacement {
  readonly rows_to_put: readonly stored_airing_row[];
  readonly rows_to_delete: readonly stored_airing_row[];
}

function episode_identity(row: airing_schedule_record): string {
  return `${String(row.media_id)}:${String(row.episode)}`;
}

/** The mark stays until the episode moves again, so a refresh in the background does not clear it unseen. */
function read_moved_from(stored_row: stored_airing_row | undefined, record: airing_schedule_record): number | null {
  if (stored_row === undefined) {
    return null;
  }
  return stored_row.airing_at_seconds === record.airing_at_seconds ? stored_row.moved_from_seconds : stored_row.airing_at_seconds;
}

/** True when a fetch of this scope would have listed the row, had AniList still held it as upcoming. */
function is_listed_by(scope: airing_scope, row: stored_airing_row, fetched_at_seconds: number): boolean {
  const { media_ids, airing_before_seconds = Number.POSITIVE_INFINITY } = scope;
  const inside_window = row.airing_at_seconds > fetched_at_seconds && row.airing_at_seconds < airing_before_seconds;
  return inside_window && (media_ids?.includes(row.media_id) ?? true);
}

/** Aired rows stay. An upcoming row in the scope that the fetch no longer lists goes. */
export function plan_airing_replacement(stored_rows: readonly stored_airing_row[], snapshot: airing_fetch_snapshot): airing_replacement {
  const { schedule_records, scope, fetched_at_ms } = snapshot;
  const stored_by_identity = new Map(stored_rows.map((row) => [episode_identity(row), row]));
  const listed_identities = new Set(schedule_records.map(episode_identity));
  const fetched_at_seconds = fetched_at_ms / MILLISECONDS_PER_SECOND;
  return {
    rows_to_put: schedule_records.map((record) => ({
      ...record,
      fetched_at_ms,
      moved_from_seconds: read_moved_from(stored_by_identity.get(episode_identity(record)), record),
    })),
    rows_to_delete: stored_rows.filter((row) => !listed_identities.has(episode_identity(row)) && is_listed_by(scope, row, fetched_at_seconds)),
  };
}
