import { read_catalog_watermark } from './catalog_watermark';
import { read_active_generation } from './catalog_store';
import { as_batch_record } from '../core/catalog_record';
// Helpers shared by the catalog storage tests. Nothing outside the tests imports this file.
import { expect, test } from 'vitest';
import { open_versioned_store, request_result, run_transaction, STORE_OPEN_STATUSES, TRANSACTION_MODES } from '../../../kernel';
import type { migration_step } from '../../../kernel';
import type { catalog_batch_record } from '../core/catalog_record';
import { CATALOG_STORE_KINDS, record_store_name_of } from '../core/catalog_store_kind';
import type { catalog_store_kind } from '../core/catalog_store_kind';
import type { media_entry_details_record } from '../core/media_entry_details_record';
import type { media_entry_record } from '../core/media_entry_record';
import { begin_catalog_import, create_catalog_stores, generation_key_range } from './catalog_store';
import type { catalog_update_batch } from './catalog_store';

export const CATALOG_FIRST_GENERATION = 1;
export const CATALOG_SECOND_GENERATION = 2;
export const CATALOG_NO_RECORDS = 0;
export const CATALOG_ONE_RECORD = 1;
const EMPTY_DATABASE_VERSION = 0;
const CATALOG_DATABASE_VERSION = 1;
const TEST_DATABASE_NAME_PREFIX = 'catalog-store-test-';
const NOT_READY_MESSAGE = 'The catalog database was expected to open';

const create_catalog_stores_step: migration_step = {
  from_version: EMPTY_DATABASE_VERSION,
  to_version: CATALOG_DATABASE_VERSION,
  run: (database) => {
    create_catalog_stores(database);
  },
};

let database_counter = 0;

function fail_unready_open(): never {
  throw new Error(NOT_READY_MESSAGE);
}

export async function open_test_catalog_database(): Promise<IDBDatabase> {
  database_counter += 1;
  const opened = await open_versioned_store({
    factory: indexedDB,
    database_name: `${TEST_DATABASE_NAME_PREFIX}${String(database_counter)}`,
    schema_version: CATALOG_DATABASE_VERSION,
    steps: [create_catalog_stores_step],
  });
  return opened.status === STORE_OPEN_STATUSES.ready ? opened.database : fail_unready_open();
}

/** Opens a fresh test database and runs one first import into it, so a test starts from an active generation. */
export async function open_database_after_import(first_import: (database: IDBDatabase) => Promise<unknown>): Promise<IDBDatabase> {
  const database = await open_test_catalog_database();
  await first_import(database);
  return database;
}

/** Defines tests that each start from a fresh database holding what first_import wrote. */
export function tests_after_import(first_import: (database: IDBDatabase) => Promise<unknown>) {
  return (title: string, check: (database: IDBDatabase) => Promise<void>): void => {
    test(title, async () => check(await open_database_after_import(first_import)));
  };
}

/** A complete import in one go: begin, write every batch, flip. Returns the generation that became active. */
async function import_batches_and_flip(database: IDBDatabase, kind_batches: readonly catalog_update_batch[]): Promise<number> {
  const catalog_import = await begin_catalog_import(database);
  await Promise.all(kind_batches.map((batch) => catalog_import.write_batch(batch.store_kind, batch.records)));
  await catalog_import.flip();
  return catalog_import.generation;
}

/** A complete import of plain text entries (the generation tests need no real record shape). */
export function import_and_flip(database: IDBDatabase, records: readonly catalog_batch_record<string>[]): Promise<number> {
  const entries_batch: catalog_update_batch = { store_kind: CATALOG_STORE_KINDS.entries, records };
  return import_batches_and_flip(database, [entries_batch]);
}

/** A complete import of the entries and the details of the same media together. */
export function import_entries_and_details_and_flip(
  database: IDBDatabase,
  entries: readonly media_entry_record[],
  details: readonly media_entry_details_record[],
): Promise<number> {
  const batches: catalog_update_batch[] = [
    { store_kind: CATALOG_STORE_KINDS.entries, records: entries.map(as_batch_record) },
    { store_kind: CATALOG_STORE_KINDS.details, records: details.map(as_batch_record) },
  ];
  return import_batches_and_flip(database, batches);
}

/** Counts the stored records of one generation in one store, whether or not that generation is active. */
export function count_generation_records(database: IDBDatabase, store_kind: catalog_store_kind, generation: number): Promise<number> {
  const store_name = record_store_name_of(store_kind);
  return run_transaction({
    database,
    store_names: [store_name],
    mode: TRANSACTION_MODES.read,
    work: (transaction) => request_result(transaction.objectStore(store_name).count(generation_key_range(generation))),
  });
}

/** Asserts how many records one generation holds in one store. */
export async function expect_generation_record_count(
  database: IDBDatabase,
  store_kind: catalog_store_kind,
  generation: number,
  expected_count: number,
): Promise<void> {
  expect(await count_generation_records(database, store_kind, generation)).toBe(expected_count);
}

export async function expect_active_generation(database: IDBDatabase, expected_generation: number): Promise<void> {
  expect(await read_active_generation(database)).toBe(expected_generation);
}

export const expect_sync_mark = (database: IDBDatabase, sync_mark: number): Promise<void> =>
  expect(read_catalog_watermark(database)).resolves.toMatchObject({ latest_updated_at: sync_mark });

/** A database whose first import holds exactly these records and has flipped. */
export function open_database_with_records(
  entries: Parameters<typeof import_entries_and_details_and_flip>[1],
  details: Parameters<typeof import_entries_and_details_and_flip>[2],
): Promise<IDBDatabase> {
  return open_database_after_import((database) => import_entries_and_details_and_flip(database, entries, details));
}
