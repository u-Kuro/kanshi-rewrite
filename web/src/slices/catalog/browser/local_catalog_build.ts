import type { stage_progress } from '../../../kernel';
import { as_batch_record } from '../core/catalog_record';
import { fetch_sync_mark, read_whole_catalog } from '../core/catalog_reading';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import type { media_page_fetch_options, media_run_summary } from '../core/media_page_fetch';
import { begin_catalog_import, publish_catalog_import, type published_catalog } from './catalog_store';

export interface catalog_request_options extends Pick<media_page_fetch_options, 'pipeline' | 'log_error_messages'> {
  readonly database: IDBDatabase;
}

export interface local_catalog_build_options extends catalog_request_options, Pick<media_page_fetch_options, 'signal'> {
  readonly progress: stage_progress;
}

export type local_catalog_build_result = published_catalog & media_run_summary;

/**
 * Builds the catalog from AniList itself, page by page into a new generation (ACID). It rejects when any id window
 * fails or nothing usable arrives, and the old catalog then stays the readable one.
 */
export async function build_catalog_locally(options: local_catalog_build_options): Promise<local_catalog_build_result> {
  const { tracker, publish_progress } = options.progress;
  const sync_mark = await fetch_sync_mark(options);
  const target_import = await begin_catalog_import(options.database);
  const run_summary = await read_whole_catalog({
    pipeline: options.pipeline,
    log_error_messages: options.log_error_messages,
    signal: options.signal,
    receive_page_entries: async (page_entries) => {
      await target_import.write_batch(CATALOG_STORE_KINDS.entries, page_entries.map(({ entry }) => as_batch_record(entry)));
      await target_import.write_batch(CATALOG_STORE_KINDS.details, page_entries.map(({ details }) => as_batch_record(details)));
    },
    report_window_read: (window_id_count, estimated_total_id_count) => {
      tracker.set_total_units(estimated_total_id_count);
      tracker.record_completed_units(window_id_count);
      publish_progress();
    },
  });
  options.signal?.throwIfAborted();
  return publish_catalog_import(options.database, target_import, run_summary, sync_mark);
}
