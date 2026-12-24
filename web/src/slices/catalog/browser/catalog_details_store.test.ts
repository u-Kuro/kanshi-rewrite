import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { as_batch_record } from '../core/catalog_record';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import type { media_entry_details_record } from '../core/media_entry_details_record';
import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
import type { media_entry_record } from '../core/media_entry_record';
import { read_media_entry, read_media_entry_details } from './catalog_record_readers';
import { begin_catalog_import, delete_inactive_generations } from './catalog_store';
import type { catalog_import } from './catalog_store';
import {
  CATALOG_FIRST_GENERATION,
  CATALOG_NO_RECORDS,
  CATALOG_ONE_RECORD,
  CATALOG_SECOND_GENERATION,
  count_generation_records,
  expect_generation_record_count,
  import_entries_and_details_and_flip,
  open_database_with_records,
  open_test_catalog_database,
} from './catalog_store_test_support';

const SAMPLE_MEDIA_ID = VALID_MEDIA_ENTRY_RECORD.media_id;
const MISSING_MEDIA_ID = 999;
const CHANGED_DURATION_MINUTES = 24;
const DETAILS_KIND = CATALOG_STORE_KINDS.details;
const EVERY_STORE_KIND = Object.values(CATALOG_STORE_KINDS);

/** The same media as read through both typed readers. */
interface both_records {
  readonly entry: media_entry_record | undefined;
  readonly details: media_entry_details_record | undefined;
}

const NOTHING_READ: both_records = { entry: undefined, details: undefined };

function open_database_with_flipped_pair(): Promise<IDBDatabase> {
  return open_database_with_records([VALID_MEDIA_ENTRY_RECORD], [VALID_MEDIA_DETAILS_RECORD]);
}

/** A test body that starts from a database whose first import (entries and details) has flipped. */
function on_flipped_pair(check: (database: IDBDatabase) => Promise<void>): () => Promise<void> {
  return async () => {
    await check(await open_database_with_flipped_pair());
  };
}

async function read_both_records(database: IDBDatabase, media_id: number): Promise<both_records> {
  return { entry: await read_media_entry(database, media_id), details: await read_media_entry_details(database, media_id) };
}

async function begin_import_with_sample_details(database: IDBDatabase): Promise<catalog_import> {
  const import_without_flip = await begin_catalog_import(database);
  await import_without_flip.write_batch(DETAILS_KIND, [as_batch_record(VALID_MEDIA_DETAILS_RECORD)]);
  return import_without_flip;
}

async function expect_generation_in_every_store(database: IDBDatabase, generation: number, expected_count: number): Promise<void> {
  const checks = EVERY_STORE_KIND.map((store_kind) => expect_generation_record_count(database, store_kind, generation, expected_count));
  await Promise.all(checks);
}

describe('the catalog details store under the same generation', () => {
  test('details written under an unflipped generation are not readable', async () => {
    const database = await open_test_catalog_database();
    const unflipped_import = await begin_import_with_sample_details(database);
    expect(await read_both_records(database, SAMPLE_MEDIA_ID)).toEqual(NOTHING_READ);
    expect(await count_generation_records(database, DETAILS_KIND, unflipped_import.generation)).toBe(CATALOG_ONE_RECORD);
  });

  test(
    'one flip makes the entries and the details readable together',
    on_flipped_pair(async (database) => {
      const both = await read_both_records(database, SAMPLE_MEDIA_ID);
      expect(both).toEqual({ entry: VALID_MEDIA_ENTRY_RECORD, details: VALID_MEDIA_DETAILS_RECORD });
    }),
  );

  test(
    'a second import removes the old generation from both stores',
    on_flipped_pair(async (database) => {
      const changed_details = { ...VALID_MEDIA_DETAILS_RECORD, duration: CHANGED_DURATION_MINUTES };
      await import_entries_and_details_and_flip(database, [VALID_MEDIA_ENTRY_RECORD], [changed_details]);
      await expect_generation_in_every_store(database, CATALOG_FIRST_GENERATION, CATALOG_ONE_RECORD);
      await delete_inactive_generations(database);
      await expect_generation_in_every_store(database, CATALOG_FIRST_GENERATION, CATALOG_NO_RECORDS);
      await expect_generation_in_every_store(database, CATALOG_SECOND_GENERATION, CATALOG_ONE_RECORD);
      expect((await read_both_records(database, SAMPLE_MEDIA_ID)).details).toEqual(changed_details);
    }),
  );

  test(
    'a new import removes the details left by an abandoned one',
    on_flipped_pair(async (database) => {
      const abandoned_import = await begin_import_with_sample_details(database);
      await begin_catalog_import(database);
      await expect_generation_record_count(database, DETAILS_KIND, abandoned_import.generation, CATALOG_NO_RECORDS);
    }),
  );

  test(
    'a missing media id gives nothing from both readers',
    on_flipped_pair(async (database) => {
      expect(await read_both_records(database, MISSING_MEDIA_ID)).toEqual(NOTHING_READ);
    }),
  );
});
