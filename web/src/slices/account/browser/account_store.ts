import * as valibot from 'valibot';
import { create_keyed_object_store, create_named_store_runner, request_result } from '../../../kernel';
import { account_session_record_schema, pending_sign_in_record_schema, type account_session_record } from '../core/account_record';
import { ACCOUNT_KEY_PATH, ACCOUNT_RECORD_KEY, ACCOUNT_STORE_NAME } from '../core/account_storage_constants';

const account_store_runner = create_named_store_runner(ACCOUNT_STORE_NAME);

/** Runs inside the versionchange transaction of the app database. */
export function create_account_stores(database: IDBDatabase): void {
  create_keyed_object_store(database, ACCOUNT_STORE_NAME, ACCOUNT_KEY_PATH);
}

function read_account_candidate(database: IDBDatabase, record_key: string): Promise<unknown> {
  return account_store_runner.read(database, (account_records) => request_result<unknown>(account_records.get(record_key)));
}

function write_account_request(database: IDBDatabase, build_request: (account_records: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return account_store_runner.write(database, (account_records) => request_result<unknown>(build_request(account_records)));
}

/** Call right before leaving for the AniList sign-in page. */
export async function mark_sign_in_pending(database: IDBDatabase, started_at_milliseconds: number): Promise<void> {
  const pending_record = valibot.parse(pending_sign_in_record_schema, {
    record_key: ACCOUNT_RECORD_KEY.pending_sign_in,
    started_at_milliseconds,
  });
  await write_account_request(database, (account_records) => account_records.put(pending_record));
}

export async function read_pending_sign_in_start(database: IDBDatabase): Promise<number | null> {
  const pending_candidate = await read_account_candidate(database, ACCOUNT_RECORD_KEY.pending_sign_in);
  return pending_candidate === undefined ? null : valibot.parse(pending_sign_in_record_schema, pending_candidate).started_at_milliseconds;
}

/** Null when nobody is signed in. */
export async function read_account_session(database: IDBDatabase): Promise<account_session_record | null> {
  const session_candidate = await read_account_candidate(database, ACCOUNT_RECORD_KEY.session);
  return session_candidate === undefined ? null : valibot.parse(account_session_record_schema, session_candidate);
}

/**
 * Stores the session and removes the pending mark in one transaction. False, and nothing written, when the mark is
 * gone: a sign out while the Viewer request was running must win.
 */
export function store_session_if_pending(database: IDBDatabase, session_record: account_session_record): Promise<boolean> {
  const checked_session = valibot.parse(account_session_record_schema, session_record);
  return account_store_runner.write(database, async (account_records) => {
    const pending_count = await request_result(account_records.count(ACCOUNT_RECORD_KEY.pending_sign_in));
    if (pending_count === 0) {
      return false;
    }
    await request_result(account_records.put(checked_session));
    await request_result(account_records.delete(ACCOUNT_RECORD_KEY.pending_sign_in));
    return true;
  });
}

/** Removes the token and any pending sign-in. Stored list data stays. */
export async function sign_out(database: IDBDatabase): Promise<void> {
  await write_account_request(database, (account_records) => account_records.clear());
}
