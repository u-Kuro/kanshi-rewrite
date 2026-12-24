import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import type { media_entry_details_record } from '../core/media_entry_details_record';
import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
import type { media_entry_record } from '../core/media_entry_record';
import { read_active_catalog_records, type active_catalog_records } from './catalog_record_readers';
import { import_entries_and_details_and_flip, open_database_with_records, open_test_catalog_database } from './catalog_store_test_support';

const LOWER_MEDIA_ID = 3;
const HIGHER_MEDIA_ID = 7;

function make_entry(media_id: number): media_entry_record {
  return { ...VALID_MEDIA_ENTRY_RECORD, media_id };
}

const lower_entry = make_entry(LOWER_MEDIA_ID);
const higher_entry = make_entry(HIGHER_MEDIA_ID);
const higher_details: media_entry_details_record = { ...VALID_MEDIA_DETAILS_RECORD, media_id: HIGHER_MEDIA_ID };

const higher_records = { entries: [higher_entry], details: [higher_details] };

async function expect_read(database: IDBDatabase, expected_records: active_catalog_records): Promise<void> {
  await expect(read_active_catalog_records(database)).resolves.toStrictEqual(expected_records);
}

describe('reading the whole active catalog', () => {
  test('reads nothing before the first import', async () => {
    await expect_read(await open_test_catalog_database(), { entries: [], details: [] });
  });

  test('reads every entry and detail record in media id order', async () => {
    const database = await open_database_with_records([higher_entry, lower_entry], [higher_details]);
    await expect_read(database, { ...higher_records, entries: [lower_entry, higher_entry] });
  });

  test('leaves out the generation that a later import replaced', async () => {
    const database = await open_database_with_records([lower_entry], []);
    await import_entries_and_details_and_flip(database, higher_records.entries, higher_records.details);
    await expect_read(database, higher_records);
  });
});
