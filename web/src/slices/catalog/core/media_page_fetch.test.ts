import { describe, expect, it } from 'vitest';
import { OUTCOME_OUTAGE_RETRIES_EXHAUSTED } from '../../../kernel';
import type { transport_response } from '../../../kernel';
import * as valibot from 'valibot';
import { ANILIST_ID_FIELD } from './media_object_adapter_constants';
import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import type { adapted_media_object } from './media_object_adapter';
import { fetch_media_pages, synchronous_page_receiver } from './media_page_fetch';
import type { completed_media_page_fetch, failed_media_page_fetch, media_page_fetch_result } from './media_page_fetch';
import { MEDIA_ID_WINDOW_SIZE, MEDIA_PAGE_FAILURE_KIND, MEDIA_PAGE_FETCH_KIND, MEDIA_PAGE_QUERY_VARIABLE, MEDIA_SORT } from './media_page_fetch_constants';
import type { answer_chooser } from './media_page_fetch_test_support';
import { answers_in_order, data_answer, error_answer, highest_id_answer, create_pipeline_over, create_recording_transport, read_sent_body } from './media_page_fetch_test_support';
import { raw_mixed_media_with_id, raw_data_of_page, raw_data_with_page, adapted_media_ids } from './media_page_fixtures_test_support';
import { HIGHEST_MEDIA_ID_QUERY, MEDIA_PAGE_QUERY } from './media_page_query';

const STATUS_BAD_REQUEST = 400;
const STATUS_FORBIDDEN = 403;
const MEDIA_TYPE_ANIME = 'ANIME';
const PAGE_SIZE = 25;
const REFUSED_MESSAGE = 'The page fetch test refused this query text.';
const PARTIAL_MESSAGE = 'One entry failed in the page fetch test.';
const DISABLED_MESSAGE = 'The API is temporarily disabled for the page fetch test.';
const READABLE_MEDIA_ID = { first: 1, second: 3, third: 4 } as const;
const INVALID_MEDIA_ID = { first: 2, second: 5 } as const;
const SKIP_TEST_READABLE_COUNT = 2;
const SMALL_HIGHEST_MEDIA_ID = 5;
const WINDOWED_HIGHEST_MEDIA_ID = 12_000;

const media_id_list_schema = valibot.array(valibot.number());

function readable_page_answer(has_next_page: boolean, readable_media_id: number, extra_raw_media: readonly unknown[] = []): transport_response {
  return data_answer(raw_data_of_page(has_next_page, [raw_mixed_media_with_id(readable_media_id), ...extra_raw_media]));
}

function invalid_raw_media(media_id: number): unknown {
  return { [ANILIST_ID_FIELD]: media_id };
}

function ids_up_to(highest_media_id: number): number[] {
  return [...new Array<undefined>(highest_media_id).keys()].map((id_offset) => id_offset + 1);
}

function expect_unusable_page(fetch_result: Awaited<ReturnType<typeof fetch_media_pages>>, failed_field_name: string): void {
  expect(failed_fetch_of(fetch_result)).toMatchObject({ failure_kind: MEDIA_PAGE_FAILURE_KIND.page_unusable, failure_detail: failed_field_name });
}

/** Answers the highest id request first; the page answers are counted from one after it. */
function after_highest_id(
  choose_page_answer: answer_chooser,
  highest_media_id: number = SMALL_HIGHEST_MEDIA_ID,
): answer_chooser {
  return (sent_count) => (sent_count === 1 ? highest_id_answer(highest_media_id) : choose_page_answer(sent_count - 1));
}

async function fetch_with_answers(choose_answer: answer_chooser, page_size: number = PAGE_SIZE) {
  const recording_transport = create_recording_transport(choose_answer);
  const logged_message_lists: (readonly string[])[] = [];
  const received_entries: adapted_media_object[] = [];
  const fetch_result = await fetch_media_pages({
    pipeline: create_pipeline_over(recording_transport.transport),
    media_type: MEDIA_TYPE_ANIME,
    page_size,
    receive_page_entries: synchronous_page_receiver((page_entries) => received_entries.push(...page_entries)),
    log_error_messages: (error_messages) => {
      logged_message_lists.push(error_messages);
    },
  });
  const sent_variables = recording_transport.sent_requests.map((sent_request) => read_sent_body(sent_request).variables);
  return { fetch_result, received_entries, sent_variables, sent_requests: recording_transport.sent_requests, logged_message_lists };
}

function completed_fetch_of(fetch_result: media_page_fetch_result): completed_media_page_fetch {
  if (fetch_result.fetch_kind !== MEDIA_PAGE_FETCH_KIND.complete) {
    throw new Error(`the fetch failed: ${fetch_result.failure_detail}`);
  }
  return fetch_result;
}

function failed_fetch_of(fetch_result: media_page_fetch_result): failed_media_page_fetch {
  if (fetch_result.fetch_kind !== MEDIA_PAGE_FETCH_KIND.failed) {
    throw new Error('the fetch was expected to fail');
  }
  return fetch_result;
}

async function fetch_completed(page_answers: readonly transport_response[]) {
  const fetched = await fetch_with_answers(after_highest_id(answers_in_order(page_answers)));
  return { ...fetched, completed_fetch: completed_fetch_of(fetched.fetch_result) };
}

describe('fetch_media_pages on the real request pipeline with a scripted transport', () => {
  it('moves an id cursor past the last received id while there is more, never sending a page number', async () => {
    const page_answers = [
      readable_page_answer(true, READABLE_MEDIA_ID.first),
      readable_page_answer(true, READABLE_MEDIA_ID.second),
      readable_page_answer(false, READABLE_MEDIA_ID.third),
    ];
    const { completed_fetch, received_entries, sent_variables } = await fetch_completed(page_answers);
    expect(adapted_media_ids(received_entries)).toEqual(Object.values(READABLE_MEDIA_ID));
    expect(completed_fetch.page_count).toBe(page_answers.length);
    expect(completed_fetch.degraded).toBe(false);
    expect(completed_fetch.query_revision).toBe(MEDIA_PAGE_QUERY.query_revision);
    expect(sent_variables).toEqual([
      { [MEDIA_PAGE_QUERY_VARIABLE.media_type]: MEDIA_TYPE_ANIME },
      ...[0, READABLE_MEDIA_ID.first, READABLE_MEDIA_ID.second].map((received_media_id) => ({
        [MEDIA_PAGE_QUERY_VARIABLE.per_page]: PAGE_SIZE,
        [MEDIA_PAGE_QUERY_VARIABLE.media_type]: MEDIA_TYPE_ANIME,
        [MEDIA_PAGE_QUERY_VARIABLE.media_ids]: ids_up_to(SMALL_HIGHEST_MEDIA_ID).slice(received_media_id),
        [MEDIA_PAGE_QUERY_VARIABLE.sort]: MEDIA_SORT.by_id,
      })),
    ]);
  });

  it('asks for every id up to the highest in windows of bounded size', async () => {
    const empty_last_page = data_answer(raw_data_of_page(false, []));
    const { sent_variables } = await fetch_with_answers(after_highest_id(() => empty_last_page, WINDOWED_HIGHEST_MEDIA_ID));
    const asked_windows = sent_variables.slice(1).map((variables) => valibot.parse(media_id_list_schema, variables[MEDIA_PAGE_QUERY_VARIABLE.media_ids]));
    expect(asked_windows.flat()).toEqual(ids_up_to(WINDOWED_HIGHEST_MEDIA_ID));
    for (const window_media_ids of asked_windows) {
      expect(window_media_ids.length).toBeLessThanOrEqual(MEDIA_ID_WINDOW_SIZE);
    }
  });

  it('asks again after a full page that claims to be the last, so nothing behind it is skipped', async () => {
    const page_answers = [readable_page_answer(false, READABLE_MEDIA_ID.first), readable_page_answer(false, SMALL_HIGHEST_MEDIA_ID)];
    const { sent_variables } = await fetch_with_answers(after_highest_id(answers_in_order(page_answers)), 1);
    expect(sent_variables.at(-1)?.[MEDIA_PAGE_QUERY_VARIABLE.media_ids]).toEqual(ids_up_to(SMALL_HIGHEST_MEDIA_ID).slice(1));
  });

  it('fails instead of repeating a request when a page with more to come brings no new id', async () => {
    const empty_page_with_more = data_answer(raw_data_of_page(true, []));
    const { fetch_result } = await fetch_with_answers(after_highest_id(() => empty_page_with_more));
    expect_unusable_page(fetch_result, RAW_PAGE_FIELD.media);
  });

  it('fails without asking for pages when the highest id answer names no media, so no empty catalog is built', async () => {
    const no_media_answer = data_answer(raw_data_with_page({ [RAW_PAGE_FIELD.media]: [] }));
    const { fetch_result, sent_requests } = await fetch_with_answers(() => no_media_answer);
    expect(failed_fetch_of(fetch_result).failure_kind).toBe(MEDIA_PAGE_FAILURE_KIND.page_unusable);
    expect(sent_requests).toHaveLength(1);
  });

  it('adds up the reports of all pages and names the first invalid ids', async () => {
    const { completed_fetch, received_entries } = await fetch_completed([
      readable_page_answer(true, READABLE_MEDIA_ID.first, [null, invalid_raw_media(INVALID_MEDIA_ID.first)]),
      readable_page_answer(false, READABLE_MEDIA_ID.second, [invalid_raw_media(INVALID_MEDIA_ID.second)]),
    ]);
    expect(received_entries).toHaveLength(SKIP_TEST_READABLE_COUNT);
    expect(completed_fetch.report.null_entry_count).toBe(1);
    expect(completed_fetch.report.invalid_entry_count).toBe(Object.values(INVALID_MEDIA_ID).length);
    expect(completed_fetch.report.first_invalid_media_ids).toEqual(Object.values(INVALID_MEDIA_ID));
  });

  it('falls back through the query variants, degrades the run and keeps the winning variant for later pages (T1)', async () => {
    const fetched = await fetch_completed([
      error_answer(STATUS_BAD_REQUEST, REFUSED_MESSAGE),
      error_answer(STATUS_BAD_REQUEST, REFUSED_MESSAGE),
      readable_page_answer(true, READABLE_MEDIA_ID.first),
      readable_page_answer(false, READABLE_MEDIA_ID.second),
    ]);
    const ladder_texts = MEDIA_PAGE_QUERY.variant_ladder.map((variant) => variant.query_text);
    expect(fetched.completed_fetch.degraded).toBe(true);
    expect(fetched.sent_requests.map((sent_request) => read_sent_body(sent_request).query)).toEqual([HIGHEST_MEDIA_ID_QUERY.variant_ladder[0].query_text, ...ladder_texts, ladder_texts[ladder_texts.length - 1]]);
  });

  it('logs the messages of a partial answer and keeps its data (T7)', async () => {
    const { fetch_result, received_entries, logged_message_lists } = await fetch_with_answers(
      after_highest_id(answers_in_order([data_answer(raw_data_of_page(false, [raw_mixed_media_with_id(READABLE_MEDIA_ID.first)]), [PARTIAL_MESSAGE])])),
    );
    expect(completed_fetch_of(fetch_result).fetch_kind).toBe(MEDIA_PAGE_FETCH_KIND.complete);
    expect(received_entries).toHaveLength(1);
    expect(logged_message_lists).toEqual([[PARTIAL_MESSAGE]]);
  });

  it('stops with the outage outcome after the last readable page when the service goes down (T8)', async () => {
    const first_page_answer = readable_page_answer(true, READABLE_MEDIA_ID.first);
    const { fetch_result } = await fetch_with_answers(after_highest_id(answers_in_order([first_page_answer])));
    expect(failed_fetch_of(fetch_result)).toEqual({
      fetch_kind: MEDIA_PAGE_FETCH_KIND.failed,
      failure_kind: MEDIA_PAGE_FAILURE_KIND.request_failed,
      failure_detail: OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
      failed_window_first_id: READABLE_MEDIA_ID.first + 1,
      pages_read_count: 1,
    });
  });

  it('treats a 403 with a GraphQL error message as an outage (T8)', async () => {
    const { fetch_result } = await fetch_with_answers(() => error_answer(STATUS_FORBIDDEN, DISABLED_MESSAGE));
    const failed_fetch = failed_fetch_of(fetch_result);
    expect(failed_fetch.failure_detail).toBe(OUTCOME_OUTAGE_RETRIES_EXHAUSTED);
    expect(failed_fetch.pages_read_count).toBe(0);
  });

  it('stops at a page that cannot be used and names the missing field', async () => {
    const { fetch_result } = await fetch_with_answers(after_highest_id(answers_in_order([data_answer(raw_data_with_page(null))])));
    expect_unusable_page(fetch_result, RAW_PAGE_FIELD.page);
    expect(failed_fetch_of(fetch_result).pages_read_count).toBe(0);
  });
});
