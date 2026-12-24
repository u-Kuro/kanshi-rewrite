import { request_result } from '../../../kernel';
import { CATALOG_META_STORE_NAME, CATALOG_RECORDS_STORE_NAME } from '../core/catalog_storage_constants';
import { media_entry_record_schema } from '../core/media_entry_record';
import type { media_refresh_patch } from '../core/media_refresh_adapter';
import { parse_stored_values, read_generation_in } from './catalog_store';

/** The stores a transaction must cover to call patch_catalog_entries_in. */
export const CATALOG_ENTRY_PATCH_STORE_NAMES: readonly string[] = [CATALOG_META_STORE_NAME, CATALOG_RECORDS_STORE_NAME];

async function patch_stored_entry(entry_store: IDBObjectStore, generation: number, patch: media_refresh_patch): Promise<void> {
  const stored_record = await request_result<unknown>(entry_store.get([generation, patch.media_id]));
  if (stored_record === undefined) {
    return;
  }
  const [stored_entry] = parse_stored_values([stored_record], media_entry_record_schema);
  await request_result(entry_store.put({ generation, media_id: patch.media_id, value: { ...stored_entry, ...patch } }));
}

/**
 * Merges refreshed fields into entries of the readable catalog, inside the caller's write transaction. A media the catalog
 * does not hold is not created from a patch. updated_at stays, so the next catalog update still reads the whole change.
 */
export async function patch_catalog_entries_in(transaction: IDBTransaction, patches: readonly media_refresh_patch[]): Promise<void> {
  const entry_store = transaction.objectStore(CATALOG_RECORDS_STORE_NAME);
  const generation = await read_generation_in(transaction);
  await Promise.all(patches.map((patch) => patch_stored_entry(entry_store, generation, patch)));
}
