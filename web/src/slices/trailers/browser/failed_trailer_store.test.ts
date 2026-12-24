import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { open_test_database } from '../../../kernel/storage/storage_test_support';
import { FAILED_TRAILER_RETRY_DELAY_MS } from '../core/failed_trailer_constants';
import { create_failed_trailer_memory, create_failed_trailer_store, is_trailer_waiting_for_retry, remember_failed_trailer } from './failed_trailer_store';

const FAILED_ID = 'failed-video';
const OTHER_ID = 'other-video';
const FAILED_AT_MS = 5000;
const RETRY_AT_MS = FAILED_AT_MS + FAILED_TRAILER_RETRY_DELAY_MS;

test('a failed trailer waits until its retry time and others do not wait', async () => {
  const database = await open_test_database(create_failed_trailer_store);
  await remember_failed_trailer(database, FAILED_ID, FAILED_AT_MS);
  const is_waiting = (trailer_id: string, now_ms: number) => is_trailer_waiting_for_retry(database, trailer_id, now_ms);
  await expect(is_waiting(FAILED_ID, RETRY_AT_MS - 1)).resolves.toBe(true);
  await expect(is_waiting(FAILED_ID, RETRY_AT_MS)).resolves.toBe(false);
  await expect(is_waiting(OTHER_ID, FAILED_AT_MS)).resolves.toBe(false);
});

test('the memory built on the database reads the clock at each call', async () => {
  const clocked_database = await open_test_database(create_failed_trailer_store);
  let now_ms = FAILED_AT_MS;
  const memory = create_failed_trailer_memory(clocked_database, () => now_ms);
  await memory.remember_failure(OTHER_ID);
  const waits = [await memory.is_waiting_for_retry(OTHER_ID)];
  now_ms = RETRY_AT_MS;
  waits.push(await memory.is_waiting_for_retry(OTHER_ID));
  expect(waits).toEqual([true, false]);
});
