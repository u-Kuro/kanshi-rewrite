import { TRANSACTION_MODES, create_keyed_object_store, create_named_store_runner, request_result } from '../../../kernel';
import type { transaction_mode } from '../../../kernel';
import * as valibot from 'valibot';
import { CUSTOM_DISLIKES_KEY_PATH, CUSTOM_DISLIKES_STORE_NAME } from '../core/custom_dislikes_storage_constants';
import type { custom_dislike_field_name } from '../core/custom_dislike_fields';
import { custom_dislike_record_schema, custom_dislike_records_schema } from '../core/custom_dislike_record';
import type { custom_dislike_record } from '../core/custom_dislike_record';

const custom_dislikes_store_runner = create_named_store_runner(CUSTOM_DISLIKES_STORE_NAME);

/** One request on the custom dislikes store in its own transaction: the callback makes the request, the result is awaited here. */
export function run_custom_dislikes_request<dislike_request_output>(
  database: IDBDatabase,
  build_request: (dislikes_store: IDBObjectStore) => IDBRequest<dislike_request_output>,
  access_mode: transaction_mode,
): Promise<dislike_request_output> {
  return custom_dislikes_store_runner.run(database, access_mode, (dislikes_store) => request_result(build_request(dislikes_store)));
}

/** Runs inside the versionchange transaction of the app database. The field name is the key, so one field holds one dislike. */
export function create_custom_dislikes_stores(database: IDBDatabase): void {
  create_keyed_object_store(database, CUSTOM_DISLIKES_STORE_NAME, CUSTOM_DISLIKES_KEY_PATH);
}

/** Every stored dislike in field name order. Nothing stored is an empty list. One corrupt record rejects the whole read: a user record is never silently dropped. */
export async function read_custom_dislikes(database: IDBDatabase): Promise<custom_dislike_record[]> {
  const stored_dislike_candidates: unknown[] = await run_custom_dislikes_request(
    database,
    (dislikes_store) => dislikes_store.getAll(),
    TRANSACTION_MODES.read,
  );
  return stored_dislike_candidates.map((stored_dislike_candidate) => valibot.parse(custom_dislike_record_schema, stored_dislike_candidate));
}

/** Checks the record first, then writes it; a record for the same field replaces the old one. */
export async function save_custom_dislike(database: IDBDatabase, new_record: custom_dislike_record): Promise<void> {
  const checked_record = valibot.parse(custom_dislike_record_schema, new_record);
  await run_custom_dislikes_request(database, (dislikes_store) => dislikes_store.put(checked_record), TRANSACTION_MODES.write);
}

/** Removes the dislike of one field. A field without a dislike is not an error. */
export async function remove_custom_dislike(database: IDBDatabase, field_name: custom_dislike_field_name): Promise<void> {
  await run_custom_dislikes_request(database, (dislikes_store) => dislikes_store.delete(field_name), TRANSACTION_MODES.write);
}

function dislikes_object_store_of(dislikes_transaction: IDBTransaction): IDBObjectStore {
  return dislikes_transaction.objectStore(CUSTOM_DISLIKES_STORE_NAME);
}

/** The stored dislikes inside a transaction the caller opened over this store, for a backup. The caller commits or aborts. One corrupt record rejects the read. */
export async function read_custom_dislike_records_in_transaction(dislikes_transaction: IDBTransaction): Promise<custom_dislike_record[]> {
  return valibot.parse(custom_dislike_records_schema, await request_result(dislikes_object_store_of(dislikes_transaction).getAll()));
}

/**
 * Replaces every stored dislike with the candidates inside a transaction the caller opened over this store, for a backup restore.
 * Every candidate is checked first, so a bad one throws before anything is written. Nothing is committed or aborted here: the caller decides.
 * The requests run in the order they are made, so the clear comes before the puts.
 */
export async function replace_custom_dislike_records_in_transaction(dislikes_transaction: IDBTransaction, candidate_records: unknown): Promise<void> {
  const checked_dislike_records = valibot.parse(custom_dislike_records_schema, candidate_records);
  const dislikes_object_store = dislikes_object_store_of(dislikes_transaction);
  await Promise.all([
    request_result(dislikes_object_store.clear()),
    ...checked_dislike_records.map((checked_dislike_record) => request_result(dislikes_object_store.put(checked_dislike_record))),
  ]);
}
