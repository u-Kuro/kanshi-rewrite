import 'fake-indexeddb/auto';
import { describe, expect, test, vi } from 'vitest';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import { IMPORT_BATCH_RECORD_COUNT, INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
import { read_media_entry, read_media_entry_details } from './catalog_record_readers';
import { CATALOG_FIRST_GENERATION, CATALOG_SECOND_GENERATION, expect_generation_record_count, open_database_after_import, open_test_catalog_database, expect_active_generation, expect_sync_mark } from './catalog_store_test_support';
import { import_initial_data } from './initial_data_import';
import type { initial_data_import_result } from './initial_data_import';
import { build_initial_data_stream, build_test_progress } from './initial_data_test_support';
import type { initial_data_file_parts } from './initial_data_test_support';

const BATCH_COUNT = 2;
const FILE_SYNC_MARK = 1_500_000_000;
const SAMPLE_MEDIA_ID = VALID_MEDIA_ENTRY_RECORD.media_id;
const ENTRY_LINE = { record_kind: 'media_entry', record: VALID_MEDIA_ENTRY_RECORD };
const DETAILS_LINE = { record_kind: 'media_entry_details', record: VALID_MEDIA_DETAILS_RECORD };
const TAG_LINE = { record_kind: 'tag_category', record: { name: 'Theme' } };
const GOOD_COUNTS = { media_entry: 1, media_entry_details: 1, tag_category: 1 };
const GOOD_LINES = [ENTRY_LINE, DETAILS_LINE, TAG_LINE];

function import_file(database: IDBDatabase, parts: initial_data_file_parts, published: string[] = []): Promise<initial_data_import_result> {
  return import_initial_data({ database, compressed_stream: build_initial_data_stream(parts), progress: build_test_progress(published) });
}

const GOOD_FILE: initial_data_file_parts = { record_counts: GOOD_COUNTS, record_lines: GOOD_LINES };

const open_database_with_catalog = (): Promise<IDBDatabase> => open_database_after_import((database) => import_file(database, GOOD_FILE));

async function expect_sample_readable(database: IDBDatabase, generation: number): Promise<void> {
  await expect_active_generation(database, generation);
  expect(await read_media_entry(database, SAMPLE_MEDIA_ID)).toEqual(VALID_MEDIA_ENTRY_RECORD);
}

describe('initial data import', () => {
  test('makes the entries and details readable and counts the kinds the web does not keep', async () => {
    const database = await open_test_catalog_database();
    await expect(import_file(database, GOOD_FILE)).resolves.toEqual({
      generation: CATALOG_FIRST_GENERATION,
      skipped_record_counts: new Map([['tag_category', 1]]),
      cleanup_failure_detail: undefined,
    });
    await expect_sample_readable(database, CATALOG_FIRST_GENERATION);
    expect(await read_media_entry_details(database, SAMPLE_MEDIA_ID)).toEqual(VALID_MEDIA_DETAILS_RECORD);
  });

  test('takes the sync mark of the file', async () => {
    const marked_database = await open_test_catalog_database();
    const mark_line = { record_kind: INITIAL_DATA_RECORD_KINDS.catalog_sync_mark, record: { latest_updated_at: FILE_SYNC_MARK } };
    const record_counts = { ...GOOD_COUNTS, [INITIAL_DATA_RECORD_KINDS.catalog_sync_mark]: 1 };
    await import_file(marked_database, { record_counts, record_lines: [...GOOD_LINES, mark_line] });
    await expect_sync_mark(marked_database, FILE_SYNC_MARK);
  });

  test('writes every batch and reports progress after each', async () => {
    const published: string[] = [];
    const record_total = IMPORT_BATCH_RECORD_COUNT + 1;
    const record_lines = Array.from({ length: record_total }, (_unused, position) => ({
      record_kind: 'media_entry',
      record: { ...VALID_MEDIA_ENTRY_RECORD, media_id: position + 1 },
    }));
    const database = await open_test_catalog_database();
    await import_file(database, { record_counts: { media_entry: record_total }, record_lines }, published);
    expect(published).toHaveLength(BATCH_COUNT);
    await expect_generation_record_count(database, CATALOG_STORE_KINDS.entries, CATALOG_FIRST_GENERATION, record_total);
  });

  test('deletes the replaced generation', async () => {
    const database = await open_database_with_catalog();
    const { generation } = await import_file(database, GOOD_FILE);
    expect(generation).toBe(CATALOG_SECOND_GENERATION);
    await expect_generation_record_count(database, CATALOG_STORE_KINDS.entries, CATALOG_FIRST_GENERATION, 0);
  });

  test('still succeeds when the replaced generation cannot be deleted', async () => {
    const real_lower_bound = IDBKeyRange.lowerBound.bind(IDBKeyRange);
    const database = await open_database_with_catalog();
    // The first call belongs to the start of the import, the second to the cleanup after the flip.
    const spy = vi.spyOn(IDBKeyRange, 'lowerBound').mockImplementationOnce(real_lower_bound).mockImplementationOnce(() => {
      throw new Error('cleanup broke');
    });
    const result = await import_file(database, GOOD_FILE);
    spy.mockRestore();
    expect(result.cleanup_failure_detail).toContain('StorageOperationError');
    await expect_active_generation(database, CATALOG_SECOND_GENERATION);
  });

  test.each([
    { problem: 'another kind of file', parts: { ...GOOD_FILE, kind: 'backup' }, failure: { reason: 'wrong-kind' } },
    { problem: 'no media entries', parts: { record_counts: {}, record_lines: [] }, failure: { reason: 'missing-records' } },
    { problem: 'fewer records than declared', parts: { ...GOOD_FILE, record_lines: [ENTRY_LINE] }, failure: { reason: 'count-mismatch' } },
    { problem: 'a record its schema rejects', parts: { ...GOOD_FILE, record_lines: [{ ...ENTRY_LINE, record: {} }] }, failure: { name: 'ValiError' } },
  ])('keeps the old catalog for $problem', async ({ parts, failure }) => {
    const database = await open_database_with_catalog();
    await expect(import_file(database, parts)).rejects.toMatchObject(failure);
    await expect_sample_readable(database, CATALOG_FIRST_GENERATION);
  });
});
