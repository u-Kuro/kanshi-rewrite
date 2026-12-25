import { MEDIA_TYPE_VALUES, type anilist_question_options, type stage_progress } from '../../../kernel';
import { LOCAL_BUILD_ERROR_NAME, LOCAL_BUILD_NO_ENTRIES_MESSAGE, LOCAL_BUILD_PAGE_SIZE } from './local_catalog_build_constants';
import type { media_page_report } from './media_page_adapter';
import { fetch_media_pages, is_failed_fetch, request_latest_change_time, type completed_media_page_fetch, type failed_media_page_fetch, type media_page_fetch_options, type media_run_summary } from './media_page_fetch';
import { LATEST_CHANGE_REQUEST_KIND, MEDIA_PAGE_FETCH_KIND } from './media_page_fetch_constants';
import { fetch_media_updates } from './media_update_fetch';
import type { completed_media_update_fetch, media_update_fetch_options, oversized_media_update } from './media_update_fetch';

export class local_catalog_build_error extends Error {
  public override readonly name = LOCAL_BUILD_ERROR_NAME;
}

function failed_fetch_error(subject: string, failed_fetch: failed_media_page_fetch): local_catalog_build_error {
  const { failure_kind, failure_detail, failed_window_first_id } = failed_fetch;
  return new local_catalog_build_error([subject, failure_kind, failure_detail, failed_window_first_id].join(' '));
}

/**
 * The sync mark of a build or update: the newest change AniList reports before the run reads anything. Whatever changes
 * while the run reads is newer than this, so the next update reads it again.
 */
export async function fetch_sync_mark(options: anilist_question_options): Promise<number> {
  const answer = await request_latest_change_time(options);
  if (is_failed_fetch(answer)) {
    throw failed_fetch_error(LATEST_CHANGE_REQUEST_KIND, answer);
  }
  return answer.found_number;
}

/** The result of one media type when it was read; throws when it was not. */
export function successful_fetch<fetch_outcome extends completed_media_page_fetch | completed_media_update_fetch | oversized_media_update>(
  media_type: string,
  fetch_result: fetch_outcome | failed_media_page_fetch,
): fetch_outcome {
  if (fetch_result.fetch_kind === MEDIA_PAGE_FETCH_KIND.failed) {
    throw failed_fetch_error(media_type, fetch_result);
  }
  return fetch_result;
}

export interface catalog_read_options extends anilist_question_options, Pick<media_page_fetch_options, 'receive_page_entries' | 'last_media_id'> {
  /** Told after each finished id window; the total is an estimate until the last type's windows end. */
  readonly report_window_read?: (window_id_count: number, estimated_total_id_count: number) => void;
}

/** Feeds each finished id window into the estimated time and shows it. */
export function window_progress_reporter({ tracker, publish_progress }: stage_progress): NonNullable<catalog_read_options['report_window_read']> {
  return (window_id_count, estimated_total_id_count) => {
    tracker.set_total_units(estimated_total_id_count);
    tracker.record_completed_units(window_id_count);
    publish_progress();
  };
}

/** Reads every media type page by page. It throws when an id window fails or nothing usable arrives. */
export async function read_whole_catalog(options: catalog_read_options): Promise<media_run_summary> {
  const page_reports: media_page_report[] = [];
  let degraded = false;
  let entry_count = 0;
  let finished_types_id_count = 0;
  for (const [type_position, media_type] of MEDIA_TYPE_VALUES.entries()) {
    let type_highest_media_id = 0;
    const fetch_result = successful_fetch(media_type, await fetch_media_pages({
      ...options,
      media_type,
      page_size: LOCAL_BUILD_PAGE_SIZE,
      receive_page_entries: async (page_entries) => {
        await options.receive_page_entries(page_entries);
        entry_count += page_entries.length;
      },
      report_window_read: (window_id_count, highest_media_id) => {
        type_highest_media_id = highest_media_id;
        // Every type still to be read is assumed to end near the same id, because both types share one id sequence.
        options.report_window_read?.(window_id_count, finished_types_id_count + highest_media_id * (MEDIA_TYPE_VALUES.length - type_position));
      },
    }));
    finished_types_id_count += type_highest_media_id;
    page_reports.push(fetch_result.report);
    degraded ||= fetch_result.degraded;
  }
  if (entry_count === 0) {
    throw new local_catalog_build_error(LOCAL_BUILD_NO_ENTRIES_MESSAGE);
  }
  return { page_reports, degraded };
}

/** What changed in every media type; undefined when one type changed too deeply to page through. Throws when a type was not read. */
export async function read_all_media_updates(
  options: Omit<media_update_fetch_options, 'media_type' | 'page_size'>,
): Promise<completed_media_update_fetch[] | undefined> {
  const fetched_types: completed_media_update_fetch[] = [];
  const paged_options = { ...options, page_size: LOCAL_BUILD_PAGE_SIZE };
  for (const media_type of MEDIA_TYPE_VALUES) {
    const fetch_result = successful_fetch(media_type, await fetch_media_updates({ ...paged_options, media_type }));
    if (fetch_result.fetch_kind === MEDIA_PAGE_FETCH_KIND.rebuild_needed) {
      return undefined;
    }
    fetched_types.push(fetch_result);
  }
  return fetched_types;
}
