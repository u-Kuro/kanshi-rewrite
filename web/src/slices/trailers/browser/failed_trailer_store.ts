import * as valibot from 'valibot';
import { create_keyed_object_store, create_named_store_runner, request_result } from '../../../kernel';
import { FAILED_TRAILER_KEY_PATH, FAILED_TRAILER_RETRY_DELAY_MS, FAILED_TRAILER_STORE_NAME } from '../core/failed_trailer_constants';
import { failed_trailer_record_schema } from '../core/failed_trailer_record';
import type { failed_trailer_memory } from './trailer_player';

const failed_trailer_runner = create_named_store_runner(FAILED_TRAILER_STORE_NAME);

/** Runs inside the versionchange transaction of the app database. The rows may be lost: the player is then simply tried again. */
export function create_failed_trailer_store(database: IDBDatabase): void {
  create_keyed_object_store(database, FAILED_TRAILER_STORE_NAME, FAILED_TRAILER_KEY_PATH);
}

export async function remember_failed_trailer(database: IDBDatabase, trailer_id: string, failed_at_ms: number): Promise<void> {
  const failed_record = valibot.parse(failed_trailer_record_schema, { trailer_id, retry_after_ms: failed_at_ms + FAILED_TRAILER_RETRY_DELAY_MS });
  await failed_trailer_runner.write(database, async (object_store) => {
    await request_result(object_store.put(failed_record));
  });
}

/** True while the player should not be tried for this video. An unreadable row counts as no row. */
export async function is_trailer_waiting_for_retry(database: IDBDatabase, trailer_id: string, now_ms: number): Promise<boolean> {
  const candidate = await failed_trailer_runner.read(database, (object_store) => request_result<unknown>(object_store.get(trailer_id)));
  return valibot.is(failed_trailer_record_schema, candidate) && candidate.retry_after_ms > now_ms;
}

export function create_failed_trailer_memory(database: IDBDatabase, read_now_ms: () => number): failed_trailer_memory {
  return {
    is_waiting_for_retry: (trailer_id) => is_trailer_waiting_for_retry(database, trailer_id, read_now_ms()),
    remember_failure: (trailer_id) => remember_failed_trailer(database, trailer_id, read_now_ms()),
  };
}
