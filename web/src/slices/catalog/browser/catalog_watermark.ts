import * as valibot from 'valibot';
import type { catalog_watermark } from '../core/media_update_fetch';
import { request_result, run_transaction, TRANSACTION_MODES } from '../../../kernel';
import { CATALOG_META_STORE_NAME, UPDATED_AT_INDEX_NAME } from '../core/catalog_storage_constants';
import { CATALOG_STORE_KINDS, record_store_name_of } from '../core/catalog_store_kind';
import { read_generation_in, read_sync_mark_in, generation_key_range } from './catalog_store';


const HIGHEST_FIRST: IDBCursorDirection = 'prev';
const generation_keyed_schema = valibot.tuple([valibot.number(), valibot.number()]);

/** The largest second key part among the keys of one generation, found with a single cursor step. */
async function read_highest_of_generation(source: IDBObjectStore | IDBIndex, generation: number): Promise<number | undefined> {
  const generation_range = generation_key_range(generation);
  const highest_cursor = await request_result(source.openKeyCursor(generation_range, HIGHEST_FIRST));
  if (highest_cursor === null) {
    return undefined;
  }
  const [, highest_value] = valibot.parse(generation_keyed_schema, highest_cursor.key);
  return highest_value;
}

/** Undefined when there is no readable catalog, which then needs the bootstrap and not an update. */
export function read_catalog_watermark(database: IDBDatabase): Promise<catalog_watermark | undefined> {
  const entry_store_name = record_store_name_of(CATALOG_STORE_KINDS.entries);
  return run_transaction({
    database,
    store_names: [entry_store_name, CATALOG_META_STORE_NAME],
    mode: TRANSACTION_MODES.read,
    work: async (transaction) => {
      const generation = await read_generation_in(transaction);
      const entry_store = transaction.objectStore(entry_store_name);
      const highest_media_id = await read_highest_of_generation(entry_store, generation);
      const latest_updated_at =
        (await read_sync_mark_in(transaction)) ?? (await read_highest_of_generation(entry_store.index(UPDATED_AT_INDEX_NAME), generation));
      return highest_media_id === undefined || latest_updated_at === undefined ? undefined : { highest_media_id, latest_updated_at };
    },
  });
}
