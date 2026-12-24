import { RESPONSE_CLASS_DATA, send_logged_request } from '../../../kernel';
import type { anilist_question_options } from '../../../kernel';
import { AIRING_FAILURE_KIND, AIRING_FETCH_KIND, AIRING_REQUEST_KIND, MAXIMUM_AIRING_ROWS_PER_REQUEST } from './airing_fetch_constants';
import { adapt_airing_page } from './airing_page_adapter';
import type { airing_page } from './airing_page_adapter';
import { AIRING_QUERY_VARIABLE, AIRING_SCHEDULES_QUERY } from './airing_query';
import type { airing_schedule_record } from './airing_schedule_record';

export interface airing_fetch_options extends anilist_question_options {
  readonly rows_per_request?: number;
}

/** Which upcoming episodes to ask for: those of some media, those before a time, or both. */
export interface airing_scope {
  readonly media_ids?: readonly number[];
  readonly airing_before_seconds?: number;
}

export interface completed_airing_fetch {
  readonly fetch_kind: typeof AIRING_FETCH_KIND.completed;
  readonly schedule_records: readonly airing_schedule_record[];
  /** For the log: an unreadable row in the second of the cursor is met, and counted, again. */
  readonly unreadable_row_count: number;
}

export interface failed_airing_fetch {
  readonly fetch_kind: typeof AIRING_FETCH_KIND.failed;
  readonly failure_kind: (typeof AIRING_FAILURE_KIND)[keyof typeof AIRING_FAILURE_KIND];
  readonly failure_detail: string;
}

export type airing_fetch_result = completed_airing_fetch | failed_airing_fetch;

/** The last second reached and the rows already received at it, which the next request leaves out. */
interface time_cursor {
  readonly airing_at_seconds: number;
  readonly schedule_ids: readonly number[];
}

interface collected_rows {
  readonly records_by_schedule_id: ReadonlyMap<number, airing_schedule_record>;
  readonly unreadable_row_count: number;
  readonly cursor: time_cursor | null;
}

interface airing_run {
  readonly options: airing_fetch_options;
  readonly scope: airing_scope;
  readonly rows_per_request: number;
}

const NOTHING_COLLECTED: collected_rows = { records_by_schedule_id: new Map(), unreadable_row_count: 0, cursor: null };

function build_query_variables({ scope, rows_per_request }: airing_run, cursor: time_cursor | null): Record<string, unknown> {
  const { media_ids, airing_before_seconds } = scope;
  return {
    [AIRING_QUERY_VARIABLE.rows_per_request]: rows_per_request,
    ...(media_ids !== undefined && { [AIRING_QUERY_VARIABLE.media_ids]: media_ids }),
    ...(airing_before_seconds !== undefined && { [AIRING_QUERY_VARIABLE.airing_before]: airing_before_seconds }),
    // "Greater than one second before" keeps the rows of the cursor second that did not fit into the last answer.
    ...(cursor !== null && {
      [AIRING_QUERY_VARIABLE.airing_after]: cursor.airing_at_seconds - 1,
      [AIRING_QUERY_VARIABLE.excluded_schedule_ids]: cursor.schedule_ids,
    }),
  };
}

/** The cursor after an answer, or null when the answer did not move it. */
function advance_cursor(cursor: time_cursor | null, schedule_records: readonly airing_schedule_record[]): time_cursor | null {
  const last_record = schedule_records.at(-1);
  if (last_record === undefined) {
    return null;
  }
  const { airing_at_seconds } = last_record;
  const known_ids = cursor?.airing_at_seconds === airing_at_seconds ? cursor.schedule_ids : [];
  const schedule_ids = new Set(known_ids);
  for (const schedule_record of schedule_records) {
    if (schedule_record.airing_at_seconds === airing_at_seconds) {
      schedule_ids.add(schedule_record.schedule_id);
    }
  }
  const moved =
    cursor === null ||
    airing_at_seconds > cursor.airing_at_seconds ||
    (airing_at_seconds === cursor.airing_at_seconds && schedule_ids.size > known_ids.length);
  return moved ? { airing_at_seconds, schedule_ids: [...schedule_ids] } : null;
}

function add_page(collected: collected_rows, page: airing_page): Omit<collected_rows, 'cursor'> {
  const records_by_schedule_id = new Map(collected.records_by_schedule_id);
  for (const schedule_record of page.schedule_records) {
    records_by_schedule_id.set(schedule_record.schedule_id, schedule_record);
  }
  const unreadable_row_count = collected.unreadable_row_count + page.raw_row_count - page.schedule_records.length;
  return { records_by_schedule_id, unreadable_row_count };
}

function build_failed_fetch(failure_kind: failed_airing_fetch['failure_kind'], failure_detail: string): failed_airing_fetch {
  return { fetch_kind: AIRING_FETCH_KIND.failed, failure_kind, failure_detail };
}

async function fetch_from_cursor(run: airing_run, collected: collected_rows): Promise<airing_fetch_result> {
  const outcome = await send_logged_request(run.options, {
    request_kind: AIRING_REQUEST_KIND,
    variant_ladder: AIRING_SCHEDULES_QUERY.variant_ladder,
    query_variables: build_query_variables(run, collected.cursor),
    access_token: null,
    manifest_endpoint_url: null,
  });
  if (outcome.outcome_kind !== RESPONSE_CLASS_DATA) {
    return build_failed_fetch(AIRING_FAILURE_KIND.request_failed, outcome.outcome_kind);
  }
  const page = adapt_airing_page(outcome.answered_data);
  if (page === null) {
    return build_failed_fetch(AIRING_FAILURE_KIND.page_unusable, outcome.variant_label);
  }
  const added = add_page(collected, page);
  // A full page counts as "more" even if hasNextPage says no: one extra request costs less than one skipped episode.
  if (!page.has_next_page && page.raw_row_count < run.rows_per_request) {
    return {
      fetch_kind: AIRING_FETCH_KIND.completed,
      schedule_records: [...added.records_by_schedule_id.values()],
      unreadable_row_count: added.unreadable_row_count,
    };
  }
  const cursor = advance_cursor(collected.cursor, page.schedule_records);
  if (cursor === null) {
    return build_failed_fetch(AIRING_FAILURE_KIND.cursor_stuck, outcome.variant_label);
  }
  return fetch_from_cursor(run, { ...added, cursor });
}

/** Every upcoming episode in the scope, or a failure; a partial list is never returned, so a store never drops rows by mistake. */
export function fetch_airing_schedules(options: airing_fetch_options, scope: airing_scope): Promise<airing_fetch_result> {
  const rows_per_request = Math.min(options.rows_per_request ?? MAXIMUM_AIRING_ROWS_PER_REQUEST, MAXIMUM_AIRING_ROWS_PER_REQUEST);
  return fetch_from_cursor({ options, scope, rows_per_request }, NOTHING_COLLECTED);
}
