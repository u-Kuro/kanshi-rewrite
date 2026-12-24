import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { LINE_FEED } from '../../../kernel';
import { build_test_catalog, make_test_directory, remove_test_directory } from './catalog_build_file_test_support';
import { catalog_validation_error, validate_catalog_file, type catalog_validation_options } from './catalog_validate_file';

const LARGER_COUNTS = { record_counts: { media_entry: 100 } };
let directory = '';
let file_path = '';
let lines: string[] = [];

beforeEach(async () => {
  directory = await make_test_directory();
  ({ file_path } = await build_test_catalog(directory));
  lines = gunzipSync(await readFile(file_path)).toString().trimEnd().split(LINE_FEED);
});
afterEach(() => remove_test_directory(directory));

/** A copy of the built file with these header fields changed and these records. */
async function write_variant(header_changes: Record<string, unknown>, records: readonly string[] = []): Promise<string> {
  const header = { ...(JSON.parse(lines[0] ?? '') as Record<string, unknown>), ...header_changes };
  const variant_path = path.join(directory, 'variant.gzip');
  await writeFile(variant_path, gzipSync([JSON.stringify(header), ...records].join(LINE_FEED)));
  return variant_path;
}

function expect_validation(options: catalog_validation_options) {
  return expect(validate_catalog_file(options));
}

describe('catalog validate gate', () => {
  test('passes a built file, alone and against an equal earlier file', async () => {
    await expect_validation({ file_path }).resolves.toBeUndefined();
    await expect_validation({ file_path, previous_file_path: file_path }).resolves.toBeUndefined();
  });

  test('fails when a count shrank too far, unless the earlier file has another format', async () => {
    await expect_validation({ file_path, previous_file_path: await write_variant(LARGER_COUNTS) }).rejects.toThrow(catalog_validation_error);
    await expect_validation({ file_path, previous_file_path: await write_variant({ ...LARGER_COUNTS, format_version: 2 }) }).resolves.toBeUndefined();
  });

  test('fails on a repeated media id', async () => {
    const [, sync_mark_line = '', first_entry_line = ''] = lines;
    const record_counts = { catalog_sync_mark: 1, media_entry: 2 };
    await expect_validation({ file_path: await write_variant({ record_counts }, [sync_mark_line, first_entry_line, first_entry_line]) }).rejects.toThrow(catalog_validation_error);
  });
});
