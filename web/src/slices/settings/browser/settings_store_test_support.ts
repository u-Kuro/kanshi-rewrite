// Helpers shared by the settings storage tests. Nothing outside the tests imports this file.
import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import type { key_value_storage } from '../../../kernel';
import { expect } from 'vitest';
import type { migration_step } from '../../../kernel';
import { open_versioned_store, STORE_OPEN_STATUSES, TRANSACTION_MODES } from '../../../kernel';
import { COLOR_SCHEME_ENTRY } from '../core/color_scheme_entry';
import type { color_scheme } from '../core/color_scheme_entry';
import { read_first_paint_cache } from '../core/first_paint_cache';
import { create_settings_stores, read_setting, run_settings_request, save_setting } from './settings_store';

const SETTINGS_EMPTY_DATABASE_VERSION = 0;
const SETTINGS_TEST_DATABASE_VERSION = 1;
const SETTINGS_TEST_DATABASE_PREFIX = 'settings-store-test-';
const SETTINGS_NOT_READY_MESSAGE = 'The settings database was expected to open';

const create_settings_stores_step: migration_step = {
  from_version: SETTINGS_EMPTY_DATABASE_VERSION,
  to_version: SETTINGS_TEST_DATABASE_VERSION,
  run: create_settings_stores,
};

let settings_database_counter = 0;

export async function open_test_settings_database(): Promise<IDBDatabase> {
  settings_database_counter += 1;
  const opened_settings_store = await open_versioned_store({
    database_name: `${SETTINGS_TEST_DATABASE_PREFIX}${String(settings_database_counter)}`,
    factory: indexedDB,
    schema_version: SETTINGS_TEST_DATABASE_VERSION,
    steps: [create_settings_stores_step],
  });
  if (opened_settings_store.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(SETTINGS_NOT_READY_MESSAGE);
  }
  return opened_settings_store.database;
}

/** A fresh database and a first paint storage, the two things every settings write touches. */
export interface settings_fixture {
  readonly database: IDBDatabase;
  readonly first_paint_storage: key_value_storage;
}

export async function open_settings_fixture(
  first_paint_storage: key_value_storage = create_memory_key_value_storage(),
): Promise<settings_fixture> {
  return { database: await open_test_settings_database(), first_paint_storage };
}

export function save_test_color_scheme(fixture: settings_fixture, new_color_scheme: color_scheme): Promise<void> {
  return save_setting({
    database: fixture.database,
    entry: COLOR_SCHEME_ENTRY,
    new_value: new_color_scheme,
    first_paint_storage: fixture.first_paint_storage,
  });
}

export function read_color_scheme(fixture: settings_fixture): Promise<color_scheme> {
  return read_setting(fixture.database, COLOR_SCHEME_ENTRY);
}

export function expect_cached_color_scheme(fixture: settings_fixture, expected_color_scheme: color_scheme): void {
  expect(read_first_paint_cache(fixture.first_paint_storage)?.color_scheme).toBe(expected_color_scheme);
}

export function put_raw_setting(database: IDBDatabase, entry_name: string, raw_value: unknown): Promise<IDBValidKey> {
  return run_settings_request(database, (settings_store) => settings_store.put(raw_value, entry_name), TRANSACTION_MODES.write);
}

export function put_raw_color_scheme(database: IDBDatabase, raw_value: unknown): Promise<IDBValidKey> {
  return put_raw_setting(database, COLOR_SCHEME_ENTRY.entry_name, raw_value);
}

export function read_stored_entry_names(database: IDBDatabase): Promise<IDBValidKey[]> {
  return run_settings_request(database, (settings_store) => settings_store.getAllKeys(), TRANSACTION_MODES.read);
}
