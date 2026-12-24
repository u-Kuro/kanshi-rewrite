import { MEDIA_TYPE, RESPONSE_CLASS_AUTHENTICATION_FAILED, RESPONSE_CLASS_DATA } from '../../../kernel';
import type { anilist_request_pipeline } from '../../../kernel';
import { adapt_user_list_chunk, first_record_per_media_id } from './user_list_chunk_adapter';
import type { readable_user_list_chunk, user_list_chunk_report } from './user_list_chunk_adapter';
import { USER_LIST_CHUNK_ADAPTATION_KIND } from './user_list_chunk_adapter_constants';
import {
  CHUNK_READING_KIND,
  FIRST_CHUNK_READ_COUNT,
  FIRST_USER_LIST_CHUNK_NUMBER,
  MAXIMUM_ENTRIES_PER_CHUNK,
  NO_CHUNKS_READ_COUNT,
  USER_LIST_FAILURE_KIND,
  USER_LIST_FETCH_KIND,
  USER_LIST_REQUEST_KIND,
} from './user_list_chunk_fetch_constants';
import { USER_LIST_QUERY } from './user_list_queries';
import { USER_LIST_QUERY_VARIABLE } from './user_list_queries_constants';
import type { user_list_entry_record, user_list_state_input } from './user_list_record';

type chunk_request = Parameters<anilist_request_pipeline['send_request']>[0];

export type user_list_media_type = (typeof MEDIA_TYPE)[keyof typeof MEDIA_TYPE];

export interface user_list_fetch_options {
  readonly pipeline: anilist_request_pipeline;
  /** The AniList user name whose lists are read. */
  readonly user_name: string;
  /** The token of a signed-in person reading their own lists, so private entries are included; null reads only public ones. */
  readonly access_token: string | null;
  /** Receives the messages of a partial answer (T7); the caller redacts tokens before it logs them. */
  readonly log_error_messages: (messages: readonly string[]) => void;
  /** The perChunk argument of every request; a value above MAXIMUM_ENTRIES_PER_CHUNK is lowered to it. */
  readonly entries_per_chunk: number;
  /** Cancels the read; the stored list is then left as it was. */
  readonly signal?: AbortSignal | undefined;
}

interface collected_chunks {
  readonly entries: readonly user_list_entry_record[];
  readonly report: user_list_chunk_report;
  readonly chunk_count: number;
  /** True when a query text that asks for fewer fields answered any chunk (T1). */
  readonly degraded: boolean;
  /** User.updatedAt in seconds, as the first chunk of the list answered it. */
  readonly user_updated_at: user_list_state_input['user_updated_at'];
}

interface completed_media_type_fetch extends collected_chunks {
  readonly fetch_kind: typeof USER_LIST_FETCH_KIND.complete;
}

/** Both lists were read. The updated time is the one of the first anime chunk: a list that changes during the fetch then looks changed at the next check and is fetched again, which is safe. */
export interface completed_user_list_fetch extends completed_media_type_fetch {
  readonly query_revision: number;
}

export interface failed_user_list_fetch {
  readonly fetch_kind: typeof USER_LIST_FETCH_KIND.failed;
  readonly failure_kind: (typeof USER_LIST_FAILURE_KIND)[keyof typeof USER_LIST_FAILURE_KIND];
  /** The outcome kind of the failed request, or the name of the field that made the chunk unreadable. */
  readonly failure_detail: string;
  readonly failed_media_type: user_list_media_type;
  readonly failed_chunk_number: number;
  /** Chunks of the failed media type that were read before the failure. */
  readonly chunks_read_count: number;
}

export type user_list_fetch_result = completed_user_list_fetch | failed_user_list_fetch;

type media_type_fetch_result = completed_media_type_fetch | failed_user_list_fetch;

interface readable_chunk_reading {
  readonly reading_kind: typeof CHUNK_READING_KIND.readable;
  readonly chunk: readable_user_list_chunk;
  readonly degraded: boolean;
}

interface failed_chunk_reading {
  readonly reading_kind: typeof CHUNK_READING_KIND.failed;
  readonly failure_kind: failed_user_list_fetch['failure_kind'];
  readonly failure_detail: string;
}

type chunk_reading = readable_chunk_reading | failed_chunk_reading;

function build_chunk_request(options: user_list_fetch_options, media_type: user_list_media_type, chunk_number: number): chunk_request {
  return {
    request_kind: USER_LIST_REQUEST_KIND,
    variant_ladder: USER_LIST_QUERY.variant_ladder,
    query_variables: {
      [USER_LIST_QUERY_VARIABLE.user_name]: options.user_name,
      [USER_LIST_QUERY_VARIABLE.media_type]: media_type,
      [USER_LIST_QUERY_VARIABLE.chunk]: chunk_number,
      [USER_LIST_QUERY_VARIABLE.per_chunk]: Math.min(options.entries_per_chunk, MAXIMUM_ENTRIES_PER_CHUNK),
    },
    access_token: options.access_token,
    manifest_endpoint_url: null,
  };
}

function build_failed_reading(failure_kind: failed_chunk_reading['failure_kind'], failure_detail: string): failed_chunk_reading {
  return { reading_kind: CHUNK_READING_KIND.failed, failure_kind, failure_detail };
}

function log_partial_answer(options: user_list_fetch_options, error_messages: readonly string[]): void {
  if (error_messages.length === 0) {
    return;
  }
  options.log_error_messages(error_messages);
}

async function read_chunk(options: user_list_fetch_options, media_type: user_list_media_type, chunk_number: number): Promise<chunk_reading> {
  const outcome = await options.pipeline.send_request({ ...build_chunk_request(options, media_type, chunk_number), signal: options.signal });
  log_partial_answer(options, outcome.error_messages);
  if (outcome.outcome_kind !== RESPONSE_CLASS_DATA) {
    return build_failed_reading(USER_LIST_FAILURE_KIND.request_failed, outcome.outcome_kind);
  }
  const adaptation = adapt_user_list_chunk(outcome.answered_data);
  if (adaptation.chunk_kind === USER_LIST_CHUNK_ADAPTATION_KIND.unreadable) {
    return build_failed_reading(USER_LIST_FAILURE_KIND.chunk_unusable, adaptation.failed_field_name);
  }
  return { reading_kind: CHUNK_READING_KIND.readable, chunk: adaptation, degraded: outcome.degraded };
}

function build_failed_fetch(
  reading: failed_chunk_reading,
  media_type: user_list_media_type,
  failed_chunk_number: number,
  chunks_read_count: number,
): failed_user_list_fetch {
  return {
    fetch_kind: USER_LIST_FETCH_KIND.failed,
    failure_kind: reading.failure_kind,
    failure_detail: reading.failure_detail,
    failed_media_type: media_type,
    failed_chunk_number,
    chunks_read_count,
  };
}

function merge_chunk_reports(first_report: user_list_chunk_report, second_report: user_list_chunk_report): user_list_chunk_report {
  return {
    null_entry_count: first_report.null_entry_count + second_report.null_entry_count,
    invalid_entry_count: first_report.invalid_entry_count + second_report.invalid_entry_count,
    repeated_media_id_count: first_report.repeated_media_id_count + second_report.repeated_media_id_count,
    invalid_list_count: first_report.invalid_list_count + second_report.invalid_list_count,
  };
}

function collect_chunk(earlier: collected_chunks | null, reading: readable_chunk_reading): collected_chunks {
  if (earlier === null) {
    return {
      entries: reading.chunk.entries,
      report: reading.chunk.report,
      chunk_count: FIRST_CHUNK_READ_COUNT,
      degraded: reading.degraded,
      user_updated_at: reading.chunk.user_updated_at,
    };
  }
  return {
    entries: [...earlier.entries, ...reading.chunk.entries],
    report: merge_chunk_reports(earlier.report, reading.chunk.report),
    chunk_count: earlier.chunk_count + 1,
    degraded: earlier.degraded || reading.degraded,
    user_updated_at: earlier.user_updated_at,
  };
}

/** An entry that moved between chunks while they were read must not be stored twice. */
function complete_media_type_fetch(collected: collected_chunks): completed_media_type_fetch {
  const entries = first_record_per_media_id(collected.entries);
  const repeated_media_id_count = collected.report.repeated_media_id_count + collected.entries.length - entries.length;
  return { fetch_kind: USER_LIST_FETCH_KIND.complete, ...collected, entries, report: { ...collected.report, repeated_media_id_count } };
}

async function fetch_chunks_from(
  options: user_list_fetch_options,
  media_type: user_list_media_type,
  chunk_number: number,
  earlier: collected_chunks | null,
): Promise<media_type_fetch_result> {
  const reading = await read_chunk(options, media_type, chunk_number);
  if (reading.reading_kind === CHUNK_READING_KIND.failed) {
    return build_failed_fetch(reading, media_type, chunk_number, earlier === null ? NO_CHUNKS_READ_COUNT : earlier.chunk_count);
  }
  const collected = collect_chunk(earlier, reading);
  return reading.chunk.has_next_chunk
    ? fetch_chunks_from(options, media_type, chunk_number + 1, collected)
    : complete_media_type_fetch(collected);
}

function build_completed_user_list_fetch(anime_fetch: completed_media_type_fetch, manga_fetch: completed_media_type_fetch): completed_user_list_fetch {
  return {
    fetch_kind: USER_LIST_FETCH_KIND.complete,
    entries: [...anime_fetch.entries, ...manga_fetch.entries],
    report: merge_chunk_reports(anime_fetch.report, manga_fetch.report),
    chunk_count: anime_fetch.chunk_count + manga_fetch.chunk_count,
    degraded: anime_fetch.degraded || manga_fetch.degraded,
    user_updated_at: anime_fetch.user_updated_at,
    query_revision: USER_LIST_QUERY.query_revision,
  };
}

async function fetch_both_media_types(options: user_list_fetch_options): Promise<user_list_fetch_result> {
  const anime_fetch = await fetch_chunks_from(options, MEDIA_TYPE.anime, FIRST_USER_LIST_CHUNK_NUMBER, null);
  if (anime_fetch.fetch_kind === USER_LIST_FETCH_KIND.failed) {
    return anime_fetch;
  }
  const manga_fetch = await fetch_chunks_from(options, MEDIA_TYPE.manga, FIRST_USER_LIST_CHUNK_NUMBER, null);
  if (manga_fetch.fetch_kind === USER_LIST_FETCH_KIND.failed) {
    return manga_fetch;
  }
  return build_completed_user_list_fetch(anime_fetch, manga_fetch);
}

/**
 * Reads the anime list, then the manga list, chunk by chunk through the request pipeline and hands every chunk to the
 * tolerant adapter. It stops at the first failure and does not throw for an AniList or network failure. When AniList
 * refuses the token, both lists are read again without it, so public entries keep updating.
 */
export async function fetch_user_list(options: user_list_fetch_options): Promise<user_list_fetch_result> {
  const fetch_result = await fetch_both_media_types(options);
  const is_token_refused =
    options.access_token !== null &&
    fetch_result.fetch_kind === USER_LIST_FETCH_KIND.failed &&
    fetch_result.failure_detail === RESPONSE_CLASS_AUTHENTICATION_FAILED;
  return is_token_refused ? fetch_both_media_types({ ...options, access_token: null }) : fetch_result;
}

/** For callers that cannot go on without the list: a failed read is thrown with its reason. */
export function require_completed_user_list_fetch(fetch_result: user_list_fetch_result): completed_user_list_fetch {
  if (fetch_result.fetch_kind === USER_LIST_FETCH_KIND.failed) {
    throw new Error(`${fetch_result.failure_kind}: ${fetch_result.failure_detail}`);
  }
  return fetch_result;
}
