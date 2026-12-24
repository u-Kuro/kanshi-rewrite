import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import type { catalog_batch_record } from '../core/catalog_record';
import { NO_ACTIVE_GENERATION } from '../core/catalog_storage_constants';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import { begin_catalog_import, delete_inactive_generations, read_catalog_record } from './catalog_store';
import type { catalog_import } from './catalog_store';
import { CATALOG_FIRST_GENERATION, CATALOG_NO_RECORDS, CATALOG_ONE_RECORD, CATALOG_SECOND_GENERATION, expect_generation_record_count, import_and_flip, open_database_after_import, open_test_catalog_database, expect_active_generation } from './catalog_store_test_support';
import * as valibot from 'valibot';

const FIRST_MEDIA_ID = 101;
const SECOND_MEDIA_ID = 102;
const THIRD_MEDIA_ID = 103;
const INVALID_MEDIA_ID = 0;
const OLD_FIRST_VALUE = 'old first entry';
const OLD_SECOND_VALUE = 'old second entry';
const NEW_FIRST_VALUE = 'new first entry';
const LEFTOVER_VALUE = 'leftover of an abandoned import';
const TWO_RECORDS = 2;
const text_schema = valibot.string();
const ENTRIES_KIND = CATALOG_STORE_KINDS.entries;

function build_record(media_id: number, value: string): catalog_batch_record<string> {
  return { media_id, value };
}

function open_database_with_old_entries(): Promise<IDBDatabase> {
  const old_records = [build_record(FIRST_MEDIA_ID, OLD_FIRST_VALUE), build_record(SECOND_MEDIA_ID, OLD_SECOND_VALUE)];
  return open_database_after_import((database) => import_and_flip(database, old_records));
}

async function begin_abandoned_import(
  database: IDBDatabase,
  first_record: catalog_batch_record<string>,
): Promise<catalog_import> {
  const started_import = await begin_catalog_import(database);
  await started_import.write_batch(ENTRIES_KIND, [first_record]);
  return started_import;
}

async function expect_old_entries_readable(database: IDBDatabase): Promise<void> {
  expect(await read_catalog_record(database, ENTRIES_KIND, FIRST_MEDIA_ID, text_schema)).toBe(OLD_FIRST_VALUE);
  expect(await read_catalog_record(database, ENTRIES_KIND, SECOND_MEDIA_ID, text_schema)).toBe(OLD_SECOND_VALUE);
}

describe('catalog storage with generations', () => {
  test('a fresh database has no active generation and no records', async () => {
    const fresh_database = await open_test_catalog_database();
    await expect_active_generation(fresh_database, NO_ACTIVE_GENERATION);
    expect(await read_catalog_record(fresh_database, ENTRIES_KIND, FIRST_MEDIA_ID, text_schema)).toBeUndefined();
  });

  test('written records become readable when the import flips', async () => {
    const flipped_database = await open_database_with_old_entries();
    await expect_active_generation(flipped_database, CATALOG_FIRST_GENERATION);
    await expect_old_entries_readable(flipped_database);
  });

  test('an import that aborts before the flip leaves the old generation readable', async () => {
    const aborted_database = await open_database_with_old_entries();
    const aborted_import = await begin_abandoned_import(aborted_database, build_record(FIRST_MEDIA_ID, NEW_FIRST_VALUE));
    expect(aborted_import.generation).toBe(CATALOG_SECOND_GENERATION);
    await expect_active_generation(aborted_database, CATALOG_FIRST_GENERATION);
    await expect_old_entries_readable(aborted_database);
  });

  test('cleanup after the flip removes the old generation and keeps the active one', async () => {
    const cleaned_database = await open_database_with_old_entries();
    await import_and_flip(cleaned_database, [build_record(FIRST_MEDIA_ID, NEW_FIRST_VALUE)]);
    await expect_generation_record_count(cleaned_database, ENTRIES_KIND, CATALOG_FIRST_GENERATION, TWO_RECORDS);
    await delete_inactive_generations(cleaned_database);
    await expect_generation_record_count(cleaned_database, ENTRIES_KIND, CATALOG_FIRST_GENERATION, CATALOG_NO_RECORDS);
    await expect_generation_record_count(cleaned_database, ENTRIES_KIND, CATALOG_SECOND_GENERATION, CATALOG_ONE_RECORD);
    expect(await read_catalog_record(cleaned_database, ENTRIES_KIND, FIRST_MEDIA_ID, text_schema)).toBe(NEW_FIRST_VALUE);
  });

  test('a new import removes the leftovers of an abandoned one before it writes', async () => {
    const restarted_database = await open_database_with_old_entries();
    const leftover_import = await begin_abandoned_import(restarted_database, build_record(THIRD_MEDIA_ID, LEFTOVER_VALUE));
    const restarted_import = await begin_abandoned_import(restarted_database, build_record(FIRST_MEDIA_ID, NEW_FIRST_VALUE));
    await restarted_import.flip();
    expect(restarted_import.generation).toBe(leftover_import.generation);
    expect(await read_catalog_record(restarted_database, ENTRIES_KIND, THIRD_MEDIA_ID, text_schema)).toBeUndefined();
    await expect_generation_record_count(restarted_database, ENTRIES_KIND, restarted_import.generation, CATALOG_ONE_RECORD);
  });

  test('only one of two imports begun from the same generation can flip', async () => {
    const competing_database = await open_test_catalog_database();
    const winning_import = await begin_catalog_import(competing_database);
    const losing_import = await begin_catalog_import(competing_database);
    await winning_import.flip();
    await expect(losing_import.flip()).rejects.toThrow();
    await expect_active_generation(competing_database, winning_import.generation);
  });

  test('a batch holding an invalid media id writes nothing', async () => {
    const invalid_database = await open_test_catalog_database();
    const rejected_import = await begin_catalog_import(invalid_database);
    const mixed_batch = [build_record(FIRST_MEDIA_ID, OLD_FIRST_VALUE), build_record(INVALID_MEDIA_ID, OLD_SECOND_VALUE)];
    await expect(rejected_import.write_batch(ENTRIES_KIND, mixed_batch)).rejects.toThrow();
    await expect_generation_record_count(invalid_database, ENTRIES_KIND, rejected_import.generation, CATALOG_NO_RECORDS);
  });

  test('a stored value that fails the reader schema is rejected', async () => {
    const strict_database = await open_database_with_old_entries();
    await expect(read_catalog_record(strict_database, ENTRIES_KIND, FIRST_MEDIA_ID, valibot.number())).rejects.toThrow();
  });
});
