import { as_batch_record } from '../core/catalog_record';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import { LOCAL_BUILD_PAGE_SIZE } from '../core/local_catalog_build_constants';
import type { media_page_fetch_options } from '../core/media_page_fetch';
import { MEDIA_PAGE_FETCH_KIND } from '../core/media_page_fetch_constants';
import { REBUILD_NEEDED } from '../core/media_update_fetch';
import { fetch_media_recheck } from '../core/media_recheck_fetch';
import type { completed_media_recheck } from '../core/media_recheck_fetch';
import type { completed_media_update_fetch, oversized_media_update } from '../core/media_update_fetch';
import { read_recheck_position, upsert_into_active_catalog } from './catalog_store';
import { read_catalog_watermark } from './catalog_watermark';
import { fetch_sync_mark, read_all_media_updates } from '../core/catalog_reading';
import type { catalog_request_options } from './local_catalog_build';

export type catalog_update_options = catalog_request_options & Pick<media_page_fetch_options, 'signal'>;

export interface completed_catalog_update extends Omit<completed_media_update_fetch, 'entries'> {
  readonly written_entry_count: number;
}

export type catalog_update_result = completed_catalog_update | oversized_media_update;

interface catalog_update_reads {
  readonly sync_mark: Awaited<ReturnType<typeof fetch_sync_mark>>;
  readonly fetched_types: readonly completed_media_update_fetch[];
  readonly recheck: completed_media_recheck | undefined;
}

/** Writes what both reads returned in one transaction and sums up the run. */
async function write_catalog_update(
  options: catalog_update_options,
  { sync_mark, fetched_types, recheck }: catalog_update_reads,
): Promise<completed_catalog_update> {
  // An entry that both reads returned is written once, with what the change walk saw.
  const all_entries = [...(recheck?.entries ?? []), ...fetched_types.flatMap(({ entries }) => entries)];
  const changed_entries = [...new Map(all_entries.map((adapted) => [adapted.entry.media_id, adapted])).values()];
  options.signal?.throwIfAborted();
  await upsert_into_active_catalog(options.database, [
    { store_kind: CATALOG_STORE_KINDS.entries, records: changed_entries.map(({ entry }) => as_batch_record(entry)) },
    { store_kind: CATALOG_STORE_KINDS.details, records: changed_entries.map(({ details }) => as_batch_record(details)) },
  ], { sync_mark, ...(recheck === undefined ? {} : { recheck_first_media_id: recheck.next_first_media_id }) });
  return {
    fetch_kind: MEDIA_PAGE_FETCH_KIND.complete,
    written_entry_count: changed_entries.length,
    page_reports: [...fetched_types.flatMap((fetched_type) => fetched_type.page_reports), ...(recheck?.page_reports ?? [])],
    degraded: recheck?.degraded === true || fetched_types.some((fetched_type) => fetched_type.degraded),
  };
}

/**
 * Brings the readable catalog up to date in one transaction (ACID): a failed or cancelled run changes nothing. It asks
 * for a rebuild when there is no catalog or the changes are too deep to page.
 */
export async function update_catalog(options: catalog_update_options): Promise<catalog_update_result> {
  const watermark = await read_catalog_watermark(options.database);
  if (watermark === undefined) {
    return REBUILD_NEEDED;
  }
  const sync_mark = await fetch_sync_mark(options);
  const fetched_types = await read_all_media_updates({ ...options, watermark });
  if (fetched_types === undefined) {
    return REBUILD_NEEDED;
  }
  const recheck = await fetch_media_recheck({
    ...options,
    page_size: LOCAL_BUILD_PAGE_SIZE,
    first_media_id: await read_recheck_position(options.database),
    highest_media_id: watermark.highest_media_id,
  });
  return write_catalog_update(options, { sync_mark, fetched_types, recheck });
}
