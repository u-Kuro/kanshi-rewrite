import type { file_fetch } from '../../../kernel';
import 'fake-indexeddb/auto';
import { describe, expect, test, vi } from 'vitest';
import { DOWNLOAD_STALL_TIMEOUT_MILLISECONDS } from '../core/initial_data_constants';
import { VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
import { read_media_entry } from './catalog_record_readers';
import { open_test_catalog_database, expect_active_generation } from './catalog_store_test_support';
import { load_initial_data_from_mirror } from './initial_data_mirror';
import { answer_with } from '../../../kernel/connectivity/answering_fetch_test_support';
import { build_initial_data_stream, build_test_progress, NOT_FOUND_STATUS, ONE_ENTRY_FILE } from './initial_data_test_support';

const MIRROR_URL = 'https://mirror.example/data/initial_data.gzip';

function load_from(database: IDBDatabase, fetch_file: file_fetch) {
  return load_initial_data_from_mirror({ database, mirror_url: MIRROR_URL, fetch_file, progress: build_test_progress() });
}

const never_answer: file_fetch = () => new Promise<Response>(() => undefined);

const stop_after_headers = answer_with(new ReadableStream<Uint8Array>());

describe('initial data from a mirror', () => {
  test('imports the file found under the base URL', async () => {
    const requested_urls: string[] = [];
    const database = await open_test_catalog_database();
    const fetch_file: file_fetch = (file_url) => {
      requested_urls.push(file_url);
      return Promise.resolve(new Response(build_initial_data_stream(ONE_ENTRY_FILE)));
    };
    await load_from(database, fetch_file);
    expect(requested_urls).toEqual([MIRROR_URL]);
    expect(await read_media_entry(database, VALID_MEDIA_ENTRY_RECORD.media_id)).toEqual(VALID_MEDIA_ENTRY_RECORD);
  });

  test.each([
    { problem: 'a missing file', fetch_file: answer_with(null, NOT_FOUND_STATUS), failure: { name: 'InitialDataDownloadError' } },
    { problem: 'a file that is not gzip', fetch_file: answer_with('<html></html>'), failure: { reason: 'not-gzip' } },
  ])('refuses $problem and keeps the catalog', async ({ fetch_file, failure }) => {
    const database = await open_test_catalog_database();
    await expect(load_from(database, fetch_file)).rejects.toMatchObject(failure);
    await expect_active_generation(database, 0);
  });

  test.each([
    { stall_point: 'before the answer', fetch_file: never_answer },
    { stall_point: 'in the middle of the file', fetch_file: stop_after_headers },
  ])('gives up on a mirror that stalls $stall_point', async ({ fetch_file }) => {
    const database = await open_test_catalog_database();
    vi.useFakeTimers();
    const outcome = expect(load_from(database, fetch_file)).rejects.toThrow('stopped sending');
    await vi.advanceTimersByTimeAsync(DOWNLOAD_STALL_TIMEOUT_MILLISECONDS);
    await outcome;
    vi.useRealTimers();
  });
});
