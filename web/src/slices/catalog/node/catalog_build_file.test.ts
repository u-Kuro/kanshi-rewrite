import 'fake-indexeddb/auto';
import { readdir, readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { MEDIA_TYPE_VALUES } from '../../../kernel';
import { expect_sync_mark, open_database_after_import } from '../browser/catalog_store_test_support';
import { import_initial_data } from '../browser/initial_data_import';
import { build_test_progress } from '../browser/initial_data_test_support';
import { BUILD_SYNC_MARK, expect_built_entries, limited_both_type_answers } from '../browser/local_catalog_build_test_support';
import { local_catalog_build_error } from '../core/catalog_reading';
import { DEPLOYED_INITIAL_DATA_FILE_NAME } from '../core/initial_data_constants';
import { build_test_catalog, make_test_directory, remove_test_directory } from './catalog_build_file_test_support';
import { create_file_byte_stream } from './catalog_file_bytes';

let output_directory = '';

beforeEach(async () => {
  output_directory = await make_test_directory();
});
afterEach(() => remove_test_directory(output_directory));

describe('catalog file build', () => {
  test('writes a file that the web importer reads, with the sync mark', async () => {
    const { file_path, record_counts } = await build_test_catalog(output_directory);
    expect(record_counts).toEqual({ catalog_sync_mark: 1, media_entry: MEDIA_TYPE_VALUES.length, media_entry_details: MEDIA_TYPE_VALUES.length });
    const database = await open_database_after_import((opened_database) =>
      import_initial_data({
        database: opened_database,
        compressed_stream: create_file_byte_stream(file_path),
        progress: build_test_progress([]),
      }),
    );
    await expect_built_entries(database);
    await expect_sync_mark(database, BUILD_SYNC_MARK);
  });

  test('a failed run keeps the earlier file and leaves nothing else', async () => {
    const { file_path } = await build_test_catalog(output_directory);
    const earlier_bytes = await readFile(file_path);
    await expect(build_test_catalog(output_directory, limited_both_type_answers.slice(0, -1))).rejects.toThrow(local_catalog_build_error);
    expect(await readFile(file_path)).toEqual(earlier_bytes);
    expect(await readdir(output_directory)).toEqual([DEPLOYED_INITIAL_DATA_FILE_NAME]);
  });
});
