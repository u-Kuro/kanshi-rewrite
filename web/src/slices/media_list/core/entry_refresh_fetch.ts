import { read_query_document, RESPONSE_CLASS_DATA } from '../../../kernel';
import type { anilist_request_pipeline } from '../../../kernel';
import entry_refresh_document_text from '../../../../../contracts/anilist/entry_refresh.graphql?raw';
import { read_media_refresh_page } from '../../catalog';
import type { media_refresh_patch, refreshed_media } from '../../catalog';
import { read_user_list_entry_record } from '../../user_list';
import type { user_list_entry_record } from '../../user_list';
import {
  ENTRY_REFRESH_FETCH_KIND,
  ENTRY_REFRESH_QUERY_VARIABLE,
  ENTRY_REFRESH_REQUEST_KIND,
  ENTRY_REFRESH_VARIANT_LABELS,
  UNREADABLE_REFRESH_DETAIL,
} from './entry_refresh_constants';

export const ENTRY_REFRESH_QUERY = read_query_document(entry_refresh_document_text, ENTRY_REFRESH_VARIANT_LABELS);

export interface entry_refresh_request {
  readonly pipeline: anilist_request_pipeline;
  /** At most one page of ids: the scheduler's batch cap. */
  readonly media_ids: readonly number[];
  /** Null when signed out: the list entry is then not asked for. */
  readonly access_token: string | null;
  readonly signal?: AbortSignal;
}

export interface refreshed_entries {
  readonly fetch_kind: typeof ENTRY_REFRESH_FETCH_KIND.refreshed;
  readonly patches: readonly media_refresh_patch[];
  readonly list_entries: readonly user_list_entry_record[];
  /** Signed in only: answered media that are not on the user's list. An unreadable list entry is in neither list. */
  readonly unlisted_media_ids: readonly number[];
}

export interface failed_entry_refresh {
  readonly fetch_kind: typeof ENTRY_REFRESH_FETCH_KIND.failed;
  readonly failure_detail: string;
}

export type entry_refresh_result = refreshed_entries | failed_entry_refresh;

function failed_refresh(failure_detail: string): failed_entry_refresh {
  return { fetch_kind: ENTRY_REFRESH_FETCH_KIND.failed, failure_detail };
}

function collect_refreshed(answered_media: readonly refreshed_media[]): refreshed_entries {
  return {
    fetch_kind: ENTRY_REFRESH_FETCH_KIND.refreshed,
    patches: answered_media.map(({ patch }) => patch),
    list_entries: answered_media.flatMap(({ raw_list_entry }) => read_user_list_entry_record(raw_list_entry) ?? []),
    unlisted_media_ids: answered_media.flatMap(({ patch, raw_list_entry }) => (raw_list_entry === null ? [patch.media_id] : [])),
  };
}

/** Asks for the changing fields of a few entries in one request, through the shared rate limiter of the pipeline. */
export async function fetch_entry_refresh(options: entry_refresh_request): Promise<entry_refresh_result> {
  const outcome = await options.pipeline.send_request({
    request_kind: ENTRY_REFRESH_REQUEST_KIND,
    variant_ladder: ENTRY_REFRESH_QUERY.variant_ladder,
    query_variables: {
      [ENTRY_REFRESH_QUERY_VARIABLE.media_ids]: options.media_ids,
      [ENTRY_REFRESH_QUERY_VARIABLE.per_page]: options.media_ids.length,
      [ENTRY_REFRESH_QUERY_VARIABLE.is_signed_in]: options.access_token !== null,
    },
    access_token: options.access_token,
    manifest_endpoint_url: null,
    signal: options.signal,
  });
  if (outcome.outcome_kind !== RESPONSE_CLASS_DATA) {
    return failed_refresh(outcome.outcome_kind);
  }
  const answered_media = read_media_refresh_page(outcome.answered_data);
  return answered_media === null ? failed_refresh(UNREADABLE_REFRESH_DETAIL) : collect_refreshed(answered_media);
}
