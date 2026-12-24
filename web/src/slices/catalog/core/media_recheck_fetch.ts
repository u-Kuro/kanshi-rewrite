import { MEDIA_TYPE_VALUES } from '../../../kernel';
import type { adapted_media_object } from './media_object_adapter';
import { fetch_media_pages, synchronous_page_receiver } from './media_page_fetch';
import type { completed_media_page_fetch, media_page_fetch_options, media_run_summary } from './media_page_fetch';
import { LOWEST_MEDIA_ID, MEDIA_PAGE_FETCH_KIND } from './media_page_fetch_constants';
import { RECHECK_ID_COUNT } from './media_update_fetch_constants';

export interface media_recheck_fetch_options extends Pick<media_page_fetch_options, 'pipeline' | 'page_size' | 'log_error_messages' | 'signal'> {
  /** Where the last re-check left off. */
  readonly first_media_id: number;
  /** The highest stored id: only ids up to here are old. */
  readonly highest_media_id: number;
}

export interface completed_media_recheck extends media_run_summary {
  readonly entries: readonly adapted_media_object[];
  readonly next_first_media_id: number;
}

/**
 * Reads one window of old ids again, for both media types, so an entry that every update missed is still found. The
 * window moves on from update to update and starts over after the highest id. It returns undefined when a request fails,
 * so the same window is read next time, and rejects only when the signal is aborted.
 */
export async function fetch_media_recheck(options: media_recheck_fetch_options): Promise<completed_media_recheck | undefined> {
  const first_media_id = options.first_media_id > options.highest_media_id ? LOWEST_MEDIA_ID : options.first_media_id;
  const last_media_id = Math.min(first_media_id + RECHECK_ID_COUNT - 1, options.highest_media_id);
  const entries: adapted_media_object[] = [];
  const type_fetches: completed_media_page_fetch[] = [];
  for (const media_type of MEDIA_TYPE_VALUES) {
    const fetched = await fetch_media_pages({
      ...options,
      media_type,
      first_media_id,
      last_media_id,
      receive_page_entries: synchronous_page_receiver((page_entries) => entries.push(...page_entries)),
    });
    if (fetched.fetch_kind === MEDIA_PAGE_FETCH_KIND.failed) {
      return undefined;
    }
    type_fetches.push(fetched);
  }
  const next_first_media_id = last_media_id === options.highest_media_id ? LOWEST_MEDIA_ID : last_media_id + 1;
  return {
    entries,
    next_first_media_id,
    page_reports: type_fetches.map(({ report }) => report),
    degraded: type_fetches.some(({ degraded }) => degraded),
  };
}
