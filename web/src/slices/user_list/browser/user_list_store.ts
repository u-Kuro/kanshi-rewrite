import * as valibot from 'valibot';
import { create_keyed_object_store, request_puts, request_result, TRANSACTION_MODES, run_transaction } from '../../../kernel';
import {
  user_list_entry_record_schema,
  user_list_entry_records_schema,
  user_list_state_input_schema,
  user_list_state_record_schema,
} from '../core/user_list_record';
import type { user_list_entry_record, user_list_state_record } from '../core/user_list_record';
import {
  USER_LIST_ENTRY_KEY_PATH,
  USER_LIST_ENTRY_STORE_NAME,
  USER_LIST_STATE_KEY,
  USER_LIST_STATE_KEY_PATH,
  USER_LIST_STATE_STORE_NAME,
  USER_LIST_STORE_NAMES,
} from '../core/user_list_storage_constants';

/** The whole stored list as one consistent picture. No state means no list has been stored yet. */
export interface stored_user_list {
  readonly state: user_list_state_record | null;
  readonly entries: readonly user_list_entry_record[];
}

type user_list_store_name = (typeof USER_LIST_STORE_NAMES)[number];

function open_list_store(transaction: IDBTransaction, list_store_name: user_list_store_name): IDBObjectStore {
  return transaction.objectStore(list_store_name);
}

function read_state_candidate(transaction: IDBTransaction): Promise<unknown> {
  return request_result(open_list_store(transaction, USER_LIST_STATE_STORE_NAME).get(USER_LIST_STATE_KEY));
}

/** Every write of the list is one transaction over both stores. */
function write_user_list<work_result>(database: IDBDatabase, work: (transaction: IDBTransaction) => Promise<work_result>): Promise<work_result> {
  return run_transaction({ database, mode: TRANSACTION_MODES.write, store_names: USER_LIST_STORE_NAMES, work });
}

/** Runs inside the versionchange transaction of the app database. The list is rebuildable from AniList, so a schema change discards and refills it. */
export function create_user_list_stores(database: IDBDatabase): void {
  create_keyed_object_store(database, USER_LIST_ENTRY_STORE_NAME, USER_LIST_ENTRY_KEY_PATH);
  create_keyed_object_store(database, USER_LIST_STATE_STORE_NAME, USER_LIST_STATE_KEY_PATH);
}

/** Reads the state and every entry in one read transaction, so they always belong together. One corrupt record rejects the whole read. */
export async function read_user_list(database: IDBDatabase): Promise<stored_user_list> {
  const stored_candidates = await run_transaction({
    database,
    mode: TRANSACTION_MODES.read,
    store_names: USER_LIST_STORE_NAMES,
    work: async (transaction) => {
      const state_candidate = await read_state_candidate(transaction);
      const entry_candidates: unknown[] = await request_result(open_list_store(transaction, USER_LIST_ENTRY_STORE_NAME).getAll());
      return { state_candidate, entry_candidates };
    },
  });
  return {
    state: stored_candidates.state_candidate === undefined ? null : valibot.parse(user_list_state_record_schema, stored_candidates.state_candidate),
    entries: valibot.parse(user_list_entry_records_schema, stored_candidates.entry_candidates),
  };
}

/**
 * Replaces the whole stored list in one write transaction: the old entries go, the new state and every new entry are written, or nothing changes.
 * Both arguments are parsed first, so a bad value rejects the call before anything is written. A media id twice in the entries is a bad value.
 */
export async function replace_user_list(database: IDBDatabase, candidate_state: unknown, candidate_entries: unknown): Promise<void> {
  const checked_state = valibot.parse(user_list_state_input_schema, candidate_state);
  const checked_entries = valibot.parse(user_list_entry_records_schema, candidate_entries);
  await write_user_list(database, async (transaction) => {
      const entry_store = open_list_store(transaction, USER_LIST_ENTRY_STORE_NAME);
      await request_result(entry_store.clear());
      await Promise.all([
        request_result(open_list_store(transaction, USER_LIST_STATE_STORE_NAME).put({ state_key: USER_LIST_STATE_KEY, ...checked_state })),
        ...request_puts(entry_store, checked_entries),
      ]);
  });
}

/** Changes to some entries of the stored list, for a write that is part of a wider transaction. */
export interface user_list_changes {
  /** Nothing is written unless the stored list is this user's. Null accepts whichever list is stored. */
  readonly expected_username: string | null;
  readonly entries: readonly user_list_entry_record[];
  readonly removed_media_ids: readonly number[];
}

/** Call inside a write transaction over USER_LIST_STORE_NAMES. False means nothing was written. */
export async function apply_user_list_changes_in(transaction: IDBTransaction, changes: user_list_changes): Promise<boolean> {
  const state_candidate = await read_state_candidate(transaction);
  const { expected_username } = changes;
  if (
    state_candidate === undefined ||
    (expected_username !== null && valibot.parse(user_list_state_record_schema, state_candidate).username !== expected_username)
  ) {
    return false;
  }
  const entry_store = open_list_store(transaction, USER_LIST_ENTRY_STORE_NAME);
  await Promise.all([
    ...request_puts(entry_store, changes.entries),
    ...changes.removed_media_ids.map((media_id) => request_result(entry_store.delete(media_id))),
  ]);
  return true;
}

/**
 * Writes one saved entry over the stored entry of the same media, in the same transaction that checks a list is stored.
 * Without a stored list of this user nothing is written and the answer is false, so one entry never stands in for a whole list
 * and never lands in another user's list.
 */
export async function put_user_list_entry(database: IDBDatabase, candidate_entry: unknown, expected_username: string): Promise<boolean> {
  const checked_entry = valibot.parse(user_list_entry_record_schema, candidate_entry);
  return write_user_list(database, (transaction) =>
    apply_user_list_changes_in(transaction, { expected_username, entries: [checked_entry], removed_media_ids: [] }),
  );
}
