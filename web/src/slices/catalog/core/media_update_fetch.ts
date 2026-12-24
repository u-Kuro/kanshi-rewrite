import type { adapted_media_object } from './media_object_adapter';
import { fetch_media_pages, is_failed_fetch, NO_COLLECTED_PAGES, read_media_page, synchronous_page_receiver } from './media_page_fetch';
import type { failed_media_page_fetch, media_page_fetch_options, media_run_summary } from './media_page_fetch';
import {
  LOWEST_MEDIA_ID,
  MAXIMUM_CHANGE_WALK_MEDIA_COUNT,
  MEDIA_PAGE_FETCH_KIND,
  MEDIA_PAGE_QUERY_VARIABLE,
  MEDIA_SORT,
} from './media_page_fetch_constants';
import { UPDATE_OVERLAP_SECONDS } from './media_update_fetch_constants';

/** How far the readable catalog reaches: an update only asks AniList for what lies beyond. */
export interface catalog_watermark {
  readonly highest_media_id: number;
  /** The sync mark of the last build or update; the newest stored change for a catalog that came without one. */
  readonly latest_updated_at: number;
}

export interface media_update_fetch_options extends Pick<
  media_page_fetch_options,
  'pipeline' | 'media_type' | 'page_size' | 'log_error_messages' | 'signal'
> {
  readonly watermark: catalog_watermark;
}

/** The changes lie deeper than AniList lets one listing be paged. */
export interface oversized_media_update {
  readonly fetch_kind: typeof MEDIA_PAGE_FETCH_KIND.rebuild_needed;
}

export const REBUILD_NEEDED: oversized_media_update = { fetch_kind: MEDIA_PAGE_FETCH_KIND.rebuild_needed };

export interface completed_media_update_fetch extends media_run_summary {
  readonly fetch_kind: typeof MEDIA_PAGE_FETCH_KIND.complete;
  readonly entries: readonly adapted_media_object[];
}

export type media_update_fetch_result = completed_media_update_fetch | oversized_media_update | failed_media_page_fetch;

/**
 * Reads what changed in one media type since the watermark: the latest changes first until they are old enough, then the
 * ids above the highest stored one. It writes nothing, and rejects only when the signal is aborted.
 */
export async function fetch_media_updates(options: media_update_fetch_options): Promise<media_update_fetch_result> {
  const changed_since = options.watermark.latest_updated_at - UPDATE_OVERLAP_SECONDS;
  const entries_by_id = new Map<number, adapted_media_object>();
  const collect_entries = (page_entries: readonly adapted_media_object[]): void => {
    for (const page_entry of page_entries) {
      entries_by_id.set(page_entry.entry.media_id, page_entry);
    }
  };
  const walk = { reached_older_entries: false };
  const change_options: media_page_fetch_options = {
    ...options,
    receive_page_entries: (page_entries) => {
      collect_entries(page_entries.filter(({ entry }) => entry.updated_at >= changed_since));
      walk.reached_older_entries ||= page_entries.some(({ entry }) => entry.updated_at < changed_since);
      return Promise.resolve();
    },
  };
  const received_media_ids = new Set<number>();
  let changes = NO_COLLECTED_PAGES;
  let has_more_media = true;
  while (has_more_media && !walk.reached_older_entries) {
    if (received_media_ids.size >= MAXIMUM_CHANGE_WALK_MEDIA_COUNT) {
      return REBUILD_NEEDED;
    }
    // Excluding what was received, instead of counting pages, also keeps media that move while the walk runs.
    const excluded_variables =
      received_media_ids.size === 0 ? {} : { [MEDIA_PAGE_QUERY_VARIABLE.excluded_media_ids]: [...received_media_ids] };
    const step = await read_media_page(
      change_options,
      {
        listing_variables: { [MEDIA_PAGE_QUERY_VARIABLE.sort]: MEDIA_SORT.latest_change_first, ...excluded_variables },
        window_first_id: LOWEST_MEDIA_ID,
        is_new_media_id: (media_id) => !received_media_ids.has(media_id),
      },
      changes,
    );
    if (is_failed_fetch(step)) {
      return step;
    }
    for (const media_id of step.received_media_ids) {
      received_media_ids.add(media_id);
    }
    changes = step.collected;
    has_more_media = step.has_more_media;
  }
  const new_ids_result = await fetch_media_pages({
    ...options,
    first_media_id: options.watermark.highest_media_id + 1,
    receive_page_entries: synchronous_page_receiver(collect_entries),
  });
  if (new_ids_result.fetch_kind === MEDIA_PAGE_FETCH_KIND.failed) {
    return new_ids_result;
  }
  return {
    fetch_kind: MEDIA_PAGE_FETCH_KIND.complete,
    entries: [...entries_by_id.values()],
    page_reports: [changes.report, new_ids_result.report],
    degraded: changes.degraded || new_ids_result.degraded,
  };
}
