import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE, OUTCOME_OUTAGE_RETRIES_EXHAUSTED, RESPONSE_CLASS_AUTHENTICATION_FAILED } from '../../../kernel';
import type { anilist_request_pipeline, answered_outcome, pipeline_outcome } from '../../../kernel';
import { RAW_USER_LIST_FIELD } from './user_list_chunk_adapter_constants';
import { fetch_user_list } from './user_list_chunk_fetch';
import { require_completed_user_list_fetch } from './user_list_chunk_fetch';
import type { failed_user_list_fetch, user_list_fetch_result } from './user_list_chunk_fetch';
import { MAXIMUM_ENTRIES_PER_CHUNK, USER_LIST_FAILURE_KIND, USER_LIST_FETCH_KIND, USER_LIST_REQUEST_KIND } from './user_list_chunk_fetch_constants';
import { USER_LIST_QUERY } from './user_list_queries';
import { raw_status_list_of, raw_chunk_of, raw_list_of } from './user_list_chunk_test_support';
import { answered_of, failed_of, scripted_pipeline_of, sent_tokens_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import type { user_list_entry_record } from './user_list_record';
import { USER_LIST_QUERY_VARIABLE } from './user_list_queries_constants';
import { USER_LIST_STATUSES } from './user_list_statuses';

const USER_NAME = 'chunk_fetch_reader';
const ENTRIES_PER_CHUNK = 50;
const OVERSIZED_ENTRIES_PER_CHUNK = 800;
const FIRST_UPDATED_AT = 1700000100;
const LATER_UPDATED_AT = 1700000200;
const FIRST_CHUNK_NUMBER = 1;
const SECOND_CHUNK_NUMBER = 2;
const THREE_CHUNKS = 3;
const TWO_REQUESTS = 2;
const MEDIA_ID = { anime_first: 21, anime_second: 22, manga_first: 31 } as const;
const PARTIAL_MESSAGE = 'One list failed in the chunk fetch test.';
const OUTAGE_MESSAGE = 'The service is down for the chunk fetch test.';
const NOT_A_LIST_TEXT = 'this is not a list';
const ACCESS_TOKEN = 'chunk_fetch_token';

type sent_request = Parameters<anilist_request_pipeline['send_request']>[0];

function record_of(media_id: number): user_list_entry_record {
  return { media_id, progress: 0, progress_volumes: 0, score: 0, list_status: USER_LIST_STATUSES.planning };
}

function chunk_answer_of(has_next_chunk: boolean, user_updated_at: number, ...media_ids: readonly number[]): answered_outcome {
  return answered_of(raw_chunk_of(has_next_chunk, [raw_status_list_of(...media_ids.map(record_of))], user_updated_at));
}

function last_chunk_answer_of(media_id: number): answered_outcome {
  return chunk_answer_of(false, FIRST_UPDATED_AT, media_id);
}

function one_chunk_per_media_type(): pipeline_outcome[] {
  return [last_chunk_answer_of(MEDIA_ID.anime_first), last_chunk_answer_of(MEDIA_ID.manga_first)];
}

function three_chunk_outcomes(second_anime_media_id: number = MEDIA_ID.anime_second): pipeline_outcome[] {
  return [
    chunk_answer_of(true, FIRST_UPDATED_AT, MEDIA_ID.anime_first),
    chunk_answer_of(false, LATER_UPDATED_AT, second_anime_media_id),
    chunk_answer_of(false, LATER_UPDATED_AT, MEDIA_ID.manga_first),
  ];
}

async function fetch_with_outcomes(outcomes: readonly pipeline_outcome[], entries_per_chunk: number = ENTRIES_PER_CHUNK, access_token: string | null = null) {
  const sent_requests: sent_request[] = [];
  const received_message_batches: (readonly string[])[] = [];
  const pipeline = scripted_pipeline_of(outcomes, sent_requests);
  const fetch_result = await fetch_user_list({
    pipeline,
    user_name: USER_NAME,
    access_token,
    entries_per_chunk,
    log_error_messages: (messages) => {
      received_message_batches.push(messages);
    },
  });
  return { fetch_result, sent_requests, received_message_batches };
}

function failed_fetch_of(fetch_result: user_list_fetch_result): failed_user_list_fetch {
  if (fetch_result.fetch_kind === USER_LIST_FETCH_KIND.complete) {
    throw new Error('the user list fetch completed although a failure was scripted');
  }
  return fetch_result;
}

function variables_of_requests(requests: readonly sent_request[]): readonly sent_request['query_variables'][] {
  return requests.map((request) => request.query_variables);
}

function expected_variables(media_type: string, chunk_number: number, per_chunk: number): Record<string, unknown> {
  return {
    [USER_LIST_QUERY_VARIABLE.per_chunk]: per_chunk,
    [USER_LIST_QUERY_VARIABLE.chunk]: chunk_number,
    [USER_LIST_QUERY_VARIABLE.media_type]: media_type,
    [USER_LIST_QUERY_VARIABLE.user_name]: USER_NAME,
  };
}

describe('fetch_user_list', () => {
  it('sends the signed-in token with every chunk', async () => {
    const { sent_requests } = await fetch_with_outcomes(three_chunk_outcomes(), ENTRIES_PER_CHUNK, ACCESS_TOKEN);
    expect(sent_tokens_of(sent_requests)).toEqual(Array(THREE_CHUNKS).fill(ACCESS_TOKEN));
  });

  it('reads the anime list then the manga list chunk by chunk and keeps the first updated time', async () => {
    const { fetch_result, sent_requests, received_message_batches } = await fetch_with_outcomes(three_chunk_outcomes());
    const completed_fetch = require_completed_user_list_fetch(fetch_result);
    expect(completed_fetch.entries.map((entry_record) => entry_record.media_id)).toEqual([MEDIA_ID.anime_first, MEDIA_ID.anime_second, MEDIA_ID.manga_first]);
    expect(completed_fetch).toMatchObject({
      chunk_count: THREE_CHUNKS,
      user_updated_at: FIRST_UPDATED_AT,
      degraded: false,
      query_revision: USER_LIST_QUERY.query_revision,
    });
    expect(variables_of_requests(sent_requests)).toEqual([
      expected_variables(MEDIA_TYPE.anime, FIRST_CHUNK_NUMBER, ENTRIES_PER_CHUNK),
      expected_variables(MEDIA_TYPE.anime, SECOND_CHUNK_NUMBER, ENTRIES_PER_CHUNK),
      expected_variables(MEDIA_TYPE.manga, FIRST_CHUNK_NUMBER, ENTRIES_PER_CHUNK),
    ]);
    expect(sent_requests.every((request) => request.request_kind === USER_LIST_REQUEST_KIND && request.access_token === null)).toBe(true);
    expect(received_message_batches).toHaveLength(0);
  });

  it('lowers a chunk size above the AniList maximum', async () => {
    const oversized_run_outcomes = one_chunk_per_media_type();
    const { sent_requests } = await fetch_with_outcomes(oversized_run_outcomes, OVERSIZED_ENTRIES_PER_CHUNK);
    expect(variables_of_requests(sent_requests).map((variables) => variables[USER_LIST_QUERY_VARIABLE.per_chunk])).toEqual([MAXIMUM_ENTRIES_PER_CHUNK, MAXIMUM_ENTRIES_PER_CHUNK]);
  });

  it('logs the messages of a partial answer, goes on and reports the degraded run', async () => {
    const partial_answer_outcomes = [
      answered_of(raw_chunk_of(false, [raw_status_list_of(record_of(MEDIA_ID.anime_first))], FIRST_UPDATED_AT), { error_messages: [PARTIAL_MESSAGE], degraded: true }),
      last_chunk_answer_of(MEDIA_ID.manga_first),
    ];
    const { fetch_result, received_message_batches } = await fetch_with_outcomes(partial_answer_outcomes);
    expect(require_completed_user_list_fetch(fetch_result).degraded).toBe(true);
    expect(received_message_batches).toStrictEqual([[PARTIAL_MESSAGE]]);
  });

  it('keeps an entry that moved between chunks once', async () => {
    const moved = await fetch_with_outcomes(three_chunk_outcomes(MEDIA_ID.anime_first));
    const { entries, report } = require_completed_user_list_fetch(moved.fetch_result);
    expect(new Set(entries.map((kept_entry) => kept_entry.media_id)).size).toBe(entries.length);
    expect(report.repeated_media_id_count).toBe(1);
  });

  it('adds up what the adapter dropped over all chunks', async () => {
    const dropped_entry_outcomes = [
      answered_of(raw_chunk_of(false, [raw_list_of(false, [null]), raw_status_list_of(record_of(MEDIA_ID.anime_first))], FIRST_UPDATED_AT)),
      answered_of(raw_chunk_of(false, [NOT_A_LIST_TEXT, raw_status_list_of(record_of(MEDIA_ID.manga_first))], FIRST_UPDATED_AT)),
    ];
    const { fetch_result } = await fetch_with_outcomes(dropped_entry_outcomes);
    expect(require_completed_user_list_fetch(fetch_result).report).toEqual({ null_entry_count: 1, invalid_entry_count: 0, repeated_media_id_count: 0, invalid_list_count: 1 });
  });

  it('names the failed request, its media type and chunk after an outage in the second chunk', async () => {
    const outage_outcomes = [chunk_answer_of(true, FIRST_UPDATED_AT, MEDIA_ID.anime_first), failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED, [OUTAGE_MESSAGE])];
    const { fetch_result, sent_requests, received_message_batches } = await fetch_with_outcomes(outage_outcomes);
    const outage_fetch = failed_fetch_of(fetch_result);
    expect(outage_fetch).toEqual({
      fetch_kind: USER_LIST_FETCH_KIND.failed,
      failure_kind: USER_LIST_FAILURE_KIND.request_failed,
      failure_detail: OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
      failed_media_type: MEDIA_TYPE.anime,
      failed_chunk_number: SECOND_CHUNK_NUMBER,
      chunks_read_count: FIRST_CHUNK_NUMBER,
    });
    expect(sent_requests).toHaveLength(TWO_REQUESTS);
    expect(received_message_batches).toStrictEqual([[OUTAGE_MESSAGE]]);
  });

  it('names the field that made the first chunk unreadable', async () => {
    const { fetch_result, sent_requests } = await fetch_with_outcomes([answered_of({})]);
    const unreadable_fetch = failed_fetch_of(fetch_result);
    expect(unreadable_fetch).toMatchObject({
      failure_kind: USER_LIST_FAILURE_KIND.chunk_unusable,
      failure_detail: RAW_USER_LIST_FIELD.collection,
      failed_media_type: MEDIA_TYPE.anime,
      failed_chunk_number: FIRST_CHUNK_NUMBER,
      chunks_read_count: 0,
    });
    expect(sent_requests).toHaveLength(FIRST_CHUNK_NUMBER);
  });

  it('stops at a failed manga list after the anime list was read', async () => {
    const failed_manga_outcomes = [last_chunk_answer_of(MEDIA_ID.anime_first), failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED)];
    const { fetch_result, sent_requests } = await fetch_with_outcomes(failed_manga_outcomes);
    expect(failed_fetch_of(fetch_result)).toMatchObject({ failed_media_type: MEDIA_TYPE.manga, failed_chunk_number: FIRST_CHUNK_NUMBER, chunks_read_count: 0 });
    expect(sent_requests).toHaveLength(TWO_REQUESTS);
  });
});

describe('a refused token', () => {
  it('reads both lists again without it, so public entries keep updating', async () => {
    const outcomes = [failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED), ...one_chunk_per_media_type()];
    const { fetch_result, sent_requests } = await fetch_with_outcomes(outcomes, ENTRIES_PER_CHUNK, ACCESS_TOKEN);
    expect(fetch_result.fetch_kind).toBe(USER_LIST_FETCH_KIND.complete);
    expect(sent_tokens_of(sent_requests)).toEqual([ACCESS_TOKEN, null, null]);
  });
});
