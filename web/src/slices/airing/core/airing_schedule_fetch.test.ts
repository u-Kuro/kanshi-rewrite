import { expect, test } from 'vitest';
import {
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
} from '../../../kernel';
import { answered_of, failed_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import type { anilist_request_pipeline } from '../../../kernel';
import { AIRING_FAILURE_KIND, AIRING_FETCH_KIND } from './airing_fetch_constants';
import { AIRING_QUERY_VARIABLE } from './airing_query';
import { fetch_airing_schedules } from './airing_schedule_fetch';
import type { airing_scope } from './airing_schedule_fetch';
import { compare_by_airing_time } from './airing_schedule_record';
import { airing_answer_of } from './airing_test_support';
import type { scheduled_row } from './airing_test_support';

const EARLY = 1000;
const SAME_SECOND = 2000;
const LATE = 3000;
const ROWS_PER_REQUEST = 2;
const FIRST_MEDIA = 10;
const SECOND_MEDIA = 20;
const SAME_SECOND_ROWS = 5;
const FIRST_MEDIA_ROWS = 3;

/** More episodes in one second than two requests hold, between an earlier and a later one. */
const UPCOMING_ROWS: readonly scheduled_row[] = [EARLY, ...Array.from({ length: SAME_SECOND_ROWS }, () => SAME_SECOND), LATE].map(
  (airing_at_seconds, row_index) => ({
    schedule_id: row_index + 1,
    media_id: row_index < FIRST_MEDIA_ROWS ? FIRST_MEDIA : SECOND_MEDIA,
    episode: row_index + 1,
    airing_at_seconds,
  }),
);

function ids_of(rows: readonly scheduled_row[]): number[] {
  return rows.map((row) => row.schedule_id);
}

type query_variables = Readonly<Record<string, unknown>>;

function read_ids(variables: query_variables, variable_name: string): readonly number[] | undefined {
  return variables[variable_name] as readonly number[] | undefined;
}

/** Answers like AniList: filtered, sorted by time and cut to one request. */
function answer_rows(rows: readonly scheduled_row[], variables: query_variables) {
  const media_ids = read_ids(variables, AIRING_QUERY_VARIABLE.media_ids);
  const excluded_ids = read_ids(variables, AIRING_QUERY_VARIABLE.excluded_schedule_ids) ?? [];
  const after = (variables[AIRING_QUERY_VARIABLE.airing_after] as number | undefined) ?? 0;
  const before = (variables[AIRING_QUERY_VARIABLE.airing_before] as number | undefined) ?? Number.MAX_SAFE_INTEGER;
  const matching_rows = rows
    .filter((row) => row.airing_at_seconds > after && row.airing_at_seconds < before && !excluded_ids.includes(row.schedule_id))
    .filter((row) => media_ids?.includes(row.media_id) ?? true)
    .toSorted(compare_by_airing_time);
  const limit = variables[AIRING_QUERY_VARIABLE.rows_per_request] as number;
  return airing_answer_of(matching_rows.slice(0, limit), matching_rows.length > limit);
}

function build_pipeline(answer: (variables: query_variables) => unknown): anilist_request_pipeline {
  return {
    send_request: ({ query_variables: variables }) => Promise.resolve(answered_of(answer(variables))),
  };
}

function fetch_with(pipeline: anilist_request_pipeline, scope: airing_scope = {}) {
  return fetch_airing_schedules({ pipeline, log_error_messages: () => undefined, rows_per_request: ROWS_PER_REQUEST }, scope);
}

async function fetch_schedule_ids(rows: readonly scheduled_row[], scope?: airing_scope) {
  const result = await fetch_with(build_pipeline((variables) => answer_rows(rows, variables)), scope);
  if (result.fetch_kind !== AIRING_FETCH_KIND.completed) {
    throw new Error(result.failure_kind);
  }
  const schedule_ids = result.schedule_records.map((record) => record.schedule_id);
  return { schedule_ids, unreadable_row_count: result.unreadable_row_count };
}

async function expect_failure(pipeline: anilist_request_pipeline, failure_kind: string): Promise<void> {
  await expect(fetch_with(pipeline)).resolves.toMatchObject({ fetch_kind: AIRING_FETCH_KIND.failed, failure_kind });
}

test('more episodes in one second than one request holds are each read once', async () => {
  await expect(fetch_schedule_ids(UPCOMING_ROWS)).resolves.toEqual({ schedule_ids: ids_of(UPCOMING_ROWS), unreadable_row_count: 0 });
});

test.each([
  { scope_name: 'some media', scope: { media_ids: [FIRST_MEDIA] }, expected_ids: ids_of(UPCOMING_ROWS.slice(0, FIRST_MEDIA_ROWS)) },
  { scope_name: 'a time window', scope: { airing_before_seconds: SAME_SECOND }, expected_ids: [1] },
])('the fetch can be limited to $scope_name', async ({ scope, expected_ids }) => {
  await expect(fetch_schedule_ids(UPCOMING_ROWS, scope)).resolves.toMatchObject({ schedule_ids: expected_ids });
});

test('an unreadable row is counted and the rest are kept', async () => {
  const broken_row: scheduled_row = { schedule_id: UPCOMING_ROWS.length + 1, media_id: FIRST_MEDIA, episode: null, airing_at_seconds: EARLY };
  const later_rows = UPCOMING_ROWS.slice(-1);
  await expect(fetch_schedule_ids([broken_row, ...later_rows])).resolves.toEqual({
    schedule_ids: ids_of(later_rows),
    unreadable_row_count: 1,
  });
});

test('a server that repeats the same rows ends the fetch instead of looping', async () => {
  const repeating_pipeline = build_pipeline(() => answer_rows(UPCOMING_ROWS, { [AIRING_QUERY_VARIABLE.rows_per_request]: ROWS_PER_REQUEST }));
  await expect_failure(repeating_pipeline, AIRING_FAILURE_KIND.cursor_stuck);
});

test('an answer that is no page and a failed request give no partial list', async () => {
  await expect_failure(build_pipeline(() => ({})), AIRING_FAILURE_KIND.page_unusable);
  const failing_pipeline: anilist_request_pipeline = {
    send_request: () => Promise.resolve(failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED)),
  };
  await expect_failure(failing_pipeline, AIRING_FAILURE_KIND.request_failed);
});
