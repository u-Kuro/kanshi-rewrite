import type { key_value_storage } from '../../../kernel';
import * as valibot from 'valibot';
import type { transaction_mode } from '../../../kernel';
import { create_named_store_runner, request_result, TRANSACTION_MODES } from '../../../kernel';
import { COLOR_SCHEME_ENTRY, color_scheme_schema } from '../core/color_scheme_entry';
import { write_first_paint_cache } from '../core/first_paint_cache';
import type { settings_entry } from '../core/settings_entry';
import { KNOWN_SETTINGS_ENTRIES } from '../core/known_settings_entries';
import { settings_stored_entries_schema } from '../core/settings_stored_entry';
import type { settings_stored_entry } from '../core/settings_stored_entry';
import { SETTINGS_ENTRIES_STORE_NAME } from '../core/settings_storage_constants';

const settings_store_runner = create_named_store_runner(SETTINGS_ENTRIES_STORE_NAME);

/** Runs one transaction on the settings store and hands the store to the work. */
export const run_settings_transaction = settings_store_runner.run;

/** One request on the settings store in its own transaction: the callback makes the request, the result is awaited here. */
export function run_settings_request<request_output>(
  database: IDBDatabase,
  make_request: (settings_store: IDBObjectStore) => IDBRequest<request_output>,
  mode: transaction_mode,
): Promise<request_output> {
  return run_settings_transaction(database, mode, (settings_store) => request_result(make_request(settings_store)));
}

/** Runs inside the versionchange transaction of the app database. Keys are the entry names, kept outside the values. */
export function create_settings_stores(database: IDBDatabase): void {
  database.createObjectStore(SETTINGS_ENTRIES_STORE_NAME);
}

/** The stored value when it passes the entry schema, otherwise the entry default. */
export async function read_setting<stored_value>(database: IDBDatabase, entry: settings_entry<stored_value>): Promise<stored_value> {
  const stored_candidate: unknown = await run_settings_request(
    database,
    (settings_store) => settings_store.get(entry.entry_name),
    TRANSACTION_MODES.read,
  );
  const checked_candidate = valibot.safeParse(entry.value_schema, stored_candidate);
  return checked_candidate.success ? checked_candidate.output : entry.default_value;
}

export interface save_setting_options<stored_value> {
  readonly database: IDBDatabase;
  readonly entry: settings_entry<stored_value>;
  readonly new_value: stored_value;
  readonly first_paint_storage: key_value_storage;
}

/** The one write path: check the value, commit it to IndexedDB, and only after the commit refresh the first paint cache. */
export async function save_setting<stored_value>(options: save_setting_options<stored_value>): Promise<void> {
  const checked_value = valibot.parse(options.entry.value_schema, options.new_value);
  await run_settings_request(
    options.database,
    (settings_store) => settings_store.put(checked_value, options.entry.entry_name),
    TRANSACTION_MODES.write,
  );
  if (options.entry === COLOR_SCHEME_ENTRY) {
    write_first_paint_cache(options.first_paint_storage, valibot.parse(color_scheme_schema, checked_value));
  }
}

/** Startup step: the cache is overwritten from IndexedDB, so a stale or hand-edited cache never survives a start. */
export async function restore_first_paint_cache(database: IDBDatabase, first_paint_storage: key_value_storage): Promise<boolean> {
  const stored_color_scheme = await read_setting(database, COLOR_SCHEME_ENTRY);
  return write_first_paint_cache(first_paint_storage, stored_color_scheme);
}

/** Deletes every stored key that no entry owns anymore, in one transaction. Returns the dropped names. */
export function drop_unknown_settings(database: IDBDatabase, known_entry_names: ReadonlySet<string>): Promise<readonly string[]> {
  return run_settings_transaction(database, TRANSACTION_MODES.write, async (settings_store) => {
    const stored_keys = await request_result(settings_store.getAllKeys());
    const unknown_names = stored_keys.map(String).filter((stored_name) => !known_entry_names.has(stored_name));
    await Promise.all(unknown_names.map((unknown_name) => request_result(settings_store.delete(unknown_name))));
    return unknown_names;
  });
}

function settings_object_store_of(settings_transaction: IDBTransaction): IDBObjectStore {
  return settings_transaction.objectStore(SETTINGS_ENTRIES_STORE_NAME);
}

/**
 * The stored entries the app owns, as names and checked values, inside a transaction the caller opened over this store, for a backup. The caller commits or aborts.
 * An entry that is missing, unknown or invalid is left out, because the app reads it as its default anyway.
 */
export async function read_settings_entries_in_transaction(settings_transaction: IDBTransaction): Promise<settings_stored_entry[]> {
  const settings_object_store = settings_object_store_of(settings_transaction);
  const stored_candidates: unknown[] = await Promise.all(
    KNOWN_SETTINGS_ENTRIES.map((known_entry) => request_result(settings_object_store.get(known_entry.entry_name))),
  );
  return KNOWN_SETTINGS_ENTRIES.flatMap((known_entry, entry_position): settings_stored_entry[] => {
    const checked_candidate = valibot.safeParse(known_entry.value_schema, stored_candidates[entry_position]);
    return checked_candidate.success ? [{ entry_name: known_entry.entry_name, value: checked_candidate.output }] : [];
  });
}

/**
 * Replaces every stored entry with the candidates inside a transaction the caller opened over this store, for a backup restore.
 * Every candidate is checked first, so a bad one throws before anything is written. Nothing is committed or aborted here: the caller decides.
 * The requests run in the order they are made, so the clear comes before the puts. The caller refreshes the first paint cache after the commit.
 */
export async function replace_settings_entries_in_transaction(settings_transaction: IDBTransaction, candidate_entries: unknown): Promise<void> {
  const checked_entries = valibot.parse(settings_stored_entries_schema, candidate_entries);
  const settings_object_store = settings_object_store_of(settings_transaction);
  await Promise.all([
    request_result(settings_object_store.clear()),
    ...checked_entries.map((checked_entry) => request_result(settings_object_store.put(checked_entry.value, checked_entry.entry_name))),
  ]);
}
