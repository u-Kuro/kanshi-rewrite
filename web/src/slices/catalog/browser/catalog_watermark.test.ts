import 'fake-indexeddb/auto';
import * as valibot from 'valibot';
import { describe, expect, test } from 'vitest';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import { begin_catalog_import, read_catalog_record, upsert_into_active_catalog } from './catalog_store';
import { CATALOG_FIRST_GENERATION, expect_active_generation, open_test_catalog_database, tests_after_import } from './catalog_store_test_support';
import { read_catalog_watermark } from './catalog_watermark';

const LOW_ID = 11;
const HIGH_ID = 12;
const NEW_ID = 13;
const UNFINISHED_ID = 99;
const INVALID_ID = 0;
const OLD_TIME = 1000;
const LATER_TIME = 2000;
const NEWEST_TIME = 3000;
const value_schema = valibot.object({ updated_at: valibot.number() });
const ENTRIES = CATALOG_STORE_KINDS.entries;

const dated = (media_id: number, updated_at: number) => ({ media_id, value: { updated_at } });

async function import_dated(database: IDBDatabase): Promise<void> {
  const first_import = await begin_catalog_import(database);
  await first_import.write_batch(ENTRIES, [dated(LOW_ID, LATER_TIME), dated(HIGH_ID, OLD_TIME)]);
  await first_import.flip();
}

const test_on_dated_catalog = tests_after_import(import_dated);

async function expect_watermark(database: IDBDatabase, highest_media_id: number, latest_updated_at: number): Promise<void> {
  await expect(read_catalog_watermark(database)).resolves.toEqual({ highest_media_id, latest_updated_at });
}

const expect_imported_watermark = (database: IDBDatabase): Promise<void> => expect_watermark(database, HIGH_ID, LATER_TIME);

const update_entries = (database: IDBDatabase, records: readonly ReturnType<typeof dated>[]) =>
  upsert_into_active_catalog(database, [{ store_kind: ENTRIES, records }]);

describe('catalog watermark and update', () => {
  test('has no watermark before a catalog is readable', async () => {
    await expect(read_catalog_watermark(await open_test_catalog_database())).resolves.toBeUndefined();
  });

  test_on_dated_catalog('reads the highest id and the latest change of the readable catalog only', async (database) => {
    const unfinished_import = await begin_catalog_import(database);
    await unfinished_import.write_batch(ENTRIES, [dated(UNFINISHED_ID, NEWEST_TIME)]);
    await expect_imported_watermark(database);
  });

  test_on_dated_catalog('changes and adds records in the readable generation', async (database) => {
    await update_entries(database, [dated(HIGH_ID, NEWEST_TIME), dated(NEW_ID, LATER_TIME)]);
    await expect_active_generation(database, CATALOG_FIRST_GENERATION);
    await expect_watermark(database, NEW_ID, NEWEST_TIME);
    await expect(read_catalog_record(database, ENTRIES, HIGH_ID, value_schema)).resolves.toEqual({ updated_at: NEWEST_TIME });
  });

  test_on_dated_catalog('writes nothing when one record of the update is unusable', async (database) => {
    await expect(update_entries(database, [dated(NEW_ID, NEWEST_TIME), dated(INVALID_ID, NEWEST_TIME)])).rejects.toThrow();
    await expect_imported_watermark(database);
  });

  test_on_dated_catalog('takes the stored sync mark over the newest stored change, until a catalog without one replaces it', async (database) => {
    await upsert_into_active_catalog(database, [], { sync_mark: OLD_TIME });
    await expect_watermark(database, HIGH_ID, OLD_TIME);
    await import_dated(database);
    await expect_imported_watermark(database);
  });

  test('refuses to update when there is no readable catalog', async () => {
    const refused_update = update_entries(await open_test_catalog_database(), [dated(NEW_ID, NEWEST_TIME)]);
    await expect(refused_update).rejects.toMatchObject({ name: 'StorageOperationError' });
  });
});
