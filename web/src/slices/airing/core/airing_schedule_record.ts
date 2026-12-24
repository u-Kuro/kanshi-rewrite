import * as valibot from 'valibot';
import { safe_integer_at_least } from '../../../kernel';

/** One upcoming episode. Several can air at the same second, and a later episode can air before an earlier one. */
export const airing_schedule_record_schema = valibot.object({
  schedule_id: safe_integer_at_least(1),
  media_id: safe_integer_at_least(1),
  episode: safe_integer_at_least(0),
  airing_at_seconds: safe_integer_at_least(1),
});

export type airing_schedule_record = valibot.InferOutput<typeof airing_schedule_record_schema>;

export const stored_airing_row_schema = valibot.object({
  ...airing_schedule_record_schema.entries,
  fetched_at_ms: safe_integer_at_least(0),
  /** Where the episode was before AniList last moved it, or null when it never moved. */
  moved_from_seconds: valibot.nullable(airing_schedule_record_schema.entries.airing_at_seconds),
});
export const stored_airing_rows_schema = valibot.array(stored_airing_row_schema);

export type stored_airing_row = valibot.InferOutput<typeof stored_airing_row_schema>;

type timed_airing_row = Pick<airing_schedule_record, 'airing_at_seconds'>;

/** Sorts soonest first. */
export function compare_by_airing_time(first_row: timed_airing_row, second_row: timed_airing_row): number {
  return first_row.airing_at_seconds - second_row.airing_at_seconds;
}
