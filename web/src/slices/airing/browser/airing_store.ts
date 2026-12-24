import * as valibot from 'valibot';
import { create_keyed_object_store, create_named_store_runner, request_puts, request_result } from '../../../kernel';
import { plan_airing_replacement } from '../core/airing_row_replacement';
import type { airing_fetch_snapshot } from '../core/airing_row_replacement';
import { compare_by_airing_time, stored_airing_rows_schema } from '../core/airing_schedule_record';
import type { stored_airing_row } from '../core/airing_schedule_record';
import { AIRING_STORE_KEY_PATH, AIRING_STORE_NAME } from '../core/airing_storage_constants';

const airing_runner = create_named_store_runner(AIRING_STORE_NAME);

/** Runs inside the versionchange transaction of the app database. The rows are rebuildable from AniList. */
export function create_airing_store(database: IDBDatabase): void {
  create_keyed_object_store(database, AIRING_STORE_NAME, AIRING_STORE_KEY_PATH);
}

/** The rows of the given media, or of every media. An array sorts after every number, so it closes the key range of one media. */
async function read_rows(object_store: IDBObjectStore, media_ids?: readonly number[]): Promise<stored_airing_row[]> {
  const queries = media_ids === undefined ? [undefined] : media_ids.map((media_id) => IDBKeyRange.bound([media_id], [media_id, []]));
  const candidates = await Promise.all(queries.map((query) => request_result<unknown[]>(object_store.getAll(query))));
  return valibot.parse(stored_airing_rows_schema, candidates.flat());
}

/** Every stored episode, soonest first. */
export async function read_airing_rows(database: IDBDatabase): Promise<stored_airing_row[]> {
  const rows = await airing_runner.read(database, (object_store) => read_rows(object_store));
  return rows.toSorted(compare_by_airing_time);
}

/** Applies one completed fetch in one transaction: moved episodes are marked and unlisted upcoming ones are removed. */
export async function replace_airing_rows(database: IDBDatabase, snapshot: airing_fetch_snapshot): Promise<void> {
  await airing_runner.write(database, async (object_store) => {
    const stored_rows = await read_rows(object_store, snapshot.scope.media_ids);
    const { rows_to_put, rows_to_delete } = plan_airing_replacement(stored_rows, snapshot);
    await Promise.all([
      ...rows_to_delete.map((row) => request_result(object_store.delete([row.media_id, row.episode]))),
      ...request_puts(object_store, rows_to_put),
    ]);
  });
}
