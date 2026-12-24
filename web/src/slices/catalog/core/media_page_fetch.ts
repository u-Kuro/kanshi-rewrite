import { RESPONSE_CLASS_DATA, build_anonymous_request, send_logged_request } from '../../../kernel';
import type { anilist_question_options, anilist_request_pipeline } from '../../../kernel';
import { read_highest_media_id, read_latest_change_time } from './first_media_value';
import type { adapted_media_object } from './media_object_adapter';
import { adapt_media_page } from './media_page_adapter';
import type { media_page_report, unrecognized_value_count } from './media_page_adapter';
import { FIRST_SKIPPED_MEDIA_ID_LIMIT, MEDIA_PAGE_ADAPTATION_KIND, RAW_PAGE_FIELD } from './media_page_adapter_constants';
import {
  EMPTY_MEDIA_PAGE_REPORT,
  LOWEST_MEDIA_ID,
  HIGHEST_MEDIA_ID_REQUEST_KIND,
  LATEST_CHANGE_REQUEST_KIND,
  MEDIA_ID_WINDOW_SIZE,
  MEDIA_PAGE_FAILURE_KIND,
  MEDIA_PAGE_FETCH_KIND,
  MEDIA_PAGE_QUERY_VARIABLE,
  MEDIA_PAGE_REQUEST_KIND,
  MEDIA_SORT,
} from './media_page_fetch_constants';
import { HIGHEST_MEDIA_ID_QUERY, LATEST_CHANGE_QUERY, MEDIA_PAGE_QUERY } from './media_page_query';

type page_request = Parameters<anilist_request_pipeline['send_request']>[0];

export interface media_page_fetch_options extends anilist_question_options {
  /** The AniList MediaType text of the pages asked for. */
  readonly media_type: string;
  /** The perPage argument of every page request. */
  readonly page_size: number;
  /** Receives the entries of every page as it arrives, so the catalog is never held whole. A rejection ends the fetch. */
  readonly receive_page_entries: (entries: readonly adapted_media_object[]) => Promise<void>;
  /** Told after each finished id window how many ids it covered and where the windows end, for the time estimate. */
  readonly report_window_read?: (window_id_count: number, highest_media_id: number) => void;
  /** Where the id windows start; an update only asks for ids above the ones it already holds. */
  readonly first_media_id?: number;
  /** Where the id windows end. Left out, AniList is asked for the highest id. */
  readonly last_media_id?: number;
}

/** What a run that read several listings reports. */
export interface media_run_summary {
  readonly page_reports: readonly media_page_report[];
  /** True when a query text that asks for fewer fields answered any page. */
  readonly degraded: boolean;
}

export interface collected_pages {
  readonly report: media_page_report;
  readonly page_count: number;
  /** True when a query text that asks for fewer fields answered any page (T1). */
  readonly degraded: boolean;
}

export interface completed_media_page_fetch extends collected_pages {
  readonly fetch_kind: typeof MEDIA_PAGE_FETCH_KIND.complete;
  readonly query_revision: number;
}

export interface failed_media_page_fetch {
  readonly fetch_kind: typeof MEDIA_PAGE_FETCH_KIND.failed;
  readonly failure_kind: (typeof MEDIA_PAGE_FAILURE_KIND)[keyof typeof MEDIA_PAGE_FAILURE_KIND];
  /** The outcome kind of the failed request, or the name of the field that made the page unusable. */
  readonly failure_detail: string;
  /** The first id of the id window that was being read; the lowest id for the other requests. */
  readonly failed_window_first_id: number;
  readonly pages_read_count: number;
}

export type media_page_fetch_result = completed_media_page_fetch | failed_media_page_fetch;

/** A page receiver for a caller that only collects the entries and has nothing to wait for. */
export function synchronous_page_receiver(
  collect: (entries: readonly adapted_media_object[]) => void,
): media_page_fetch_options['receive_page_entries'] {
  return (entries) => {
    collect(entries);
    return Promise.resolve();
  };
}

export const NO_COLLECTED_PAGES: collected_pages = { report: EMPTY_MEDIA_PAGE_REPORT, page_count: 0, degraded: false };

function merge_unrecognized_value_counts(
  known_counts: readonly unrecognized_value_count[],
  new_counts: readonly unrecognized_value_count[],
): readonly unrecognized_value_count[] {
  const merged_counts = new Map<string, unrecognized_value_count>();
  for (const value_count of [...known_counts, ...new_counts]) {
    const count_key = JSON.stringify([value_count.field_name, value_count.raw_text]);
    const known_count = merged_counts.get(count_key);
    merged_counts.set(count_key, known_count === undefined ? value_count : { ...known_count, count: known_count.count + value_count.count });
  }
  return [...merged_counts.values()];
}

function merge_page_reports(known_report: media_page_report, page_report: media_page_report): media_page_report {
  return {
    null_entry_count: known_report.null_entry_count + page_report.null_entry_count,
    invalid_entry_count: known_report.invalid_entry_count + page_report.invalid_entry_count,
    first_invalid_media_ids: [...known_report.first_invalid_media_ids, ...page_report.first_invalid_media_ids].slice(
      0,
      FIRST_SKIPPED_MEDIA_ID_LIMIT,
    ),
    unrecognized_value_counts: merge_unrecognized_value_counts(known_report.unrecognized_value_counts, page_report.unrecognized_value_counts),
  };
}

function build_failed_fetch(
  failure_kind: failed_media_page_fetch['failure_kind'],
  failure_detail: string,
  window_first_id: number,
  collected: collected_pages,
): failed_media_page_fetch {
  return {
    fetch_kind: MEDIA_PAGE_FETCH_KIND.failed,
    failure_kind,
    failure_detail,
    failed_window_first_id: window_first_id,
    pages_read_count: collected.page_count,
  };
}

function build_completed_fetch(collected: collected_pages): completed_media_page_fetch {
  return {
    fetch_kind: MEDIA_PAGE_FETCH_KIND.complete,
    report: collected.report,
    page_count: collected.page_count,
    degraded: collected.degraded,
    query_revision: MEDIA_PAGE_QUERY.query_revision,
  };
}

export function is_failed_fetch(step: object): step is failed_media_page_fetch {
  return 'fetch_kind' in step;
}

interface data_answer {
  readonly answered_data: unknown;
  readonly degraded: boolean;
}

/** Sends one request, logs its messages and hands the answered data to read_data. An answer without data becomes the failed fetch. */
async function request_and_read<read_value>(
  options: anilist_question_options,
  request: page_request,
  window_first_id: number,
  collected: collected_pages,
  read_data: (answer: data_answer) => read_value | Promise<read_value>,
): Promise<read_value | failed_media_page_fetch> {
  const outcome = await send_logged_request(options, request);
  return outcome.outcome_kind === RESPONSE_CLASS_DATA
    ? read_data(outcome)
    : build_failed_fetch(MEDIA_PAGE_FAILURE_KIND.request_failed, outcome.outcome_kind, window_first_id, collected);
}

/** Asks a question answered by one number of the first media; an answer without it is a failed fetch. */
function request_first_media_number(options: anilist_question_options, request: page_request, read_number: (answered_data: unknown) => number | null) {
  return request_and_read(options, request, LOWEST_MEDIA_ID, NO_COLLECTED_PAGES, (answer) => {
    const found_number = read_number(answer.answered_data);
    return found_number === null
      ? build_failed_fetch(MEDIA_PAGE_FAILURE_KIND.page_unusable, RAW_PAGE_FIELD.media, LOWEST_MEDIA_ID, NO_COLLECTED_PAGES)
      : { found_number };
  });
}

function request_highest_media_id(options: media_page_fetch_options) {
  const request = build_anonymous_request(HIGHEST_MEDIA_ID_REQUEST_KIND, HIGHEST_MEDIA_ID_QUERY.variant_ladder, {
    [MEDIA_PAGE_QUERY_VARIABLE.media_type]: options.media_type,
  });
  // No id at all would build an empty catalog over the old one, so it counts as a failure.
  return request_first_media_number(options, request, read_highest_media_id);
}

/** The newest change AniList reports right now, over both media types. */
export function request_latest_change_time(options: anilist_question_options) {
  const request = build_anonymous_request(LATEST_CHANGE_REQUEST_KIND, LATEST_CHANGE_QUERY.variant_ladder, {});
  return request_first_media_number(options, request, read_latest_change_time);
}

export interface media_page_question {
  readonly listing_variables: page_request['query_variables'];
  readonly window_first_id: number;
  /** True for an id the caller had not received yet: a page with more to come must bring one, or the next request would repeat. */
  readonly is_new_media_id: (media_id: number) => boolean;
}

export interface media_page_step {
  readonly collected: collected_pages;
  /** True when AniList may hold more media for the same question, so the caller must ask again. */
  readonly has_more_media: boolean;
  readonly received_media_ids: readonly number[];
}

/** Reads the first page of one question and hands its entries to the caller. */
export function read_media_page(
  options: media_page_fetch_options,
  question: media_page_question,
  collected: collected_pages,
): Promise<media_page_step | failed_media_page_fetch> {
  const { listing_variables, window_first_id, is_new_media_id } = question;
  const request = build_anonymous_request(MEDIA_PAGE_REQUEST_KIND, MEDIA_PAGE_QUERY.variant_ladder, {
    [MEDIA_PAGE_QUERY_VARIABLE.per_page]: options.page_size,
    [MEDIA_PAGE_QUERY_VARIABLE.media_type]: options.media_type,
    ...listing_variables,
  });
  return request_and_read(options, request, window_first_id, collected, async (answer) => {
    const adaptation = adapt_media_page(answer.answered_data);
    if (adaptation.page_kind === MEDIA_PAGE_ADAPTATION_KIND.unusable) {
      return build_failed_fetch(MEDIA_PAGE_FAILURE_KIND.page_unusable, adaptation.failed_field_name, window_first_id, collected);
    }
    // A full page counts as "more" even if hasNextPage says no: one extra request costs less than one skipped media.
    const has_more_media = adaptation.has_next_page || adaptation.raw_entry_count >= options.page_size;
    if (has_more_media && !adaptation.received_media_ids.some(is_new_media_id)) {
      return build_failed_fetch(MEDIA_PAGE_FAILURE_KIND.page_unusable, RAW_PAGE_FIELD.media, window_first_id, collected);
    }
    await options.receive_page_entries(adaptation.entries);
    return {
      collected: {
        report: merge_page_reports(collected.report, adaptation.report),
        page_count: collected.page_count + 1,
        degraded: collected.degraded || answer.degraded,
      },
      has_more_media,
      received_media_ids: adaptation.received_media_ids,
    };
  });
}

/**
 * Reads the whole catalog of one media type through the request pipeline and hands every page to the tolerant adapter.
 * One id cursor walks from the first id to the highest: after a full page it continues right after the last id received,
 * otherwise past the asked window. It does not throw for an AniList or network failure.
 */
export async function fetch_media_pages(options: media_page_fetch_options): Promise<media_page_fetch_result> {
  const highest_answer = options.last_media_id === undefined ? await request_highest_media_id(options) : { found_number: options.last_media_id };
  if (is_failed_fetch(highest_answer)) {
    return highest_answer;
  }
  const highest_media_id = highest_answer.found_number;
  let collected = NO_COLLECTED_PAGES;
  let window_first_id = options.first_media_id ?? LOWEST_MEDIA_ID;
  while (window_first_id <= highest_media_id) {
    const cursor_media_id = window_first_id;
    const window_media_ids = Array.from(
      { length: Math.min(MEDIA_ID_WINDOW_SIZE, highest_media_id - cursor_media_id + 1) },
      (_, id_offset) => cursor_media_id + id_offset,
    );
    const question: media_page_question = {
      listing_variables: { [MEDIA_PAGE_QUERY_VARIABLE.sort]: MEDIA_SORT.by_id, [MEDIA_PAGE_QUERY_VARIABLE.media_ids]: window_media_ids },
      window_first_id: cursor_media_id,
      is_new_media_id: (media_id) => media_id >= cursor_media_id,
    };
    const step = await read_media_page(options, question, collected);
    if (is_failed_fetch(step)) {
      return step;
    }
    collected = step.collected;
    window_first_id = step.has_more_media ? Math.max(...step.received_media_ids) + 1 : cursor_media_id + window_media_ids.length;
    options.report_window_read?.(window_first_id - cursor_media_id, highest_media_id);
  }
  return build_completed_fetch(collected);
}
