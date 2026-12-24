import { expect, test, vi } from 'vitest';
import {
  REFRESH_BATCH_IDS_MAX,
  REFRESH_FAILURE_COOL_OFF_MILLISECONDS,
  REFRESH_OPENED_AGE_MILLISECONDS,
  REFRESH_OPENED_WINDOW_MILLISECONDS,
  REFRESH_PRIORITY,
  REFRESH_VISIBLE_DWELL_MILLISECONDS,
} from './entry_refresh_constants';
import { create_entry_refresh_scheduler } from './entry_refresh_scheduler';
import type { entry_refresh_options, refresh_priority } from './entry_refresh_scheduler';

const FIRST_ID = 1;
const SECOND_ID = 2;
const THIRD_ID = 3;
const ONE_REQUEST = 1;
const TWO_REQUESTS = 2;
const ALMOST_DWELLED = REFRESH_VISIBLE_DWELL_MILLISECONDS - 1;

function start_scheduler(refresh_answer: entry_refresh_options['refresh_entries'] = () => Promise.resolve()) {
  vi.useFakeTimers();
  const refresh_entries = vi.fn(refresh_answer);
  const log_failure = vi.fn();
  const scheduler = create_entry_refresh_scheduler({ refresh_entries, log_failure });
  const ask_as = (priority: refresh_priority) => (media_id: number) => {
    scheduler.request_refresh(media_id, priority);
  };
  const open = ask_as(REFRESH_PRIORITY.opened);
  const pass = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds);
  const read_batches = () => refresh_entries.mock.calls.map(([media_ids]) => media_ids);
  const open_all = async (media_ids: readonly number[]) => {
    media_ids.forEach(open);
    await pass(REFRESH_OPENED_WINDOW_MILLISECONDS);
  };
  const open_and_count = async (media_id: number) => {
    await open_all([media_id]);
    return read_batches().length;
  };
  return { scheduler, log_failure, see: ask_as(REFRESH_PRIORITY.visible), pass, read_batches, open_all, open_and_count };
}

test('ids asked inside the window become one request, opened first and duplicates dropped', async () => {
  const run = start_scheduler();
  run.see(THIRD_ID);
  await run.open_all([FIRST_ID, FIRST_ID, SECOND_ID]);
  expect(run.read_batches()).toEqual([[FIRST_ID, SECOND_ID, THIRD_ID]]);
});

test('cards in view wait until scrolling rests, and a card that left is not asked for', async () => {
  const run = start_scheduler();
  [FIRST_ID, SECOND_ID].forEach(run.see);
  run.scheduler.withdraw_visible(SECOND_ID);
  await run.pass(ALMOST_DWELLED);
  run.scheduler.report_scroll_movement();
  await run.pass(ALMOST_DWELLED);
  const batches_before_rest = run.read_batches();
  await run.pass(1);
  expect([batches_before_rest, run.read_batches()]).toEqual([[], [[FIRST_ID]]]);
});

test('a fresh entry is skipped until the age of its trigger has passed', async () => {
  const run = start_scheduler();
  const counts = [await run.open_and_count(FIRST_ID), await run.open_and_count(FIRST_ID)];
  await run.pass(REFRESH_OPENED_AGE_MILLISECONDS);
  run.see(FIRST_ID);
  await run.pass(REFRESH_VISIBLE_DWELL_MILLISECONDS);
  counts.push(run.read_batches().length, await run.open_and_count(FIRST_ID));
  expect(counts).toEqual([ONE_REQUEST, ONE_REQUEST, ONE_REQUEST, TWO_REQUESTS]);
});

test('a failure is only logged, and the entry may be asked again after the cool-off', async () => {
  const failure = new Error('offline');
  const run = start_scheduler(() => Promise.reject(failure));
  const first_count = await run.open_and_count(SECOND_ID);
  const repeated_count = await run.open_and_count(SECOND_ID);
  await run.pass(REFRESH_FAILURE_COOL_OFF_MILLISECONDS);
  expect([first_count, repeated_count, await run.open_and_count(SECOND_ID)]).toEqual([ONE_REQUEST, ONE_REQUEST, TWO_REQUESTS]);
  expect(run.log_failure).toHaveBeenCalledWith(failure);
});

test('one capped request runs at a time, and an id already asked for is not asked again', async () => {
  let finish_request = (): void => undefined;
  const run = start_scheduler(() => new Promise<void>((resolve) => (finish_request = resolve)));
  const media_ids = Array.from({ length: REFRESH_BATCH_IDS_MAX + 1 }, (_unused, position) => position);
  await run.open_all(media_ids);
  await run.open_all([FIRST_ID]);
  const batches_while_busy = run.read_batches();
  finish_request();
  await run.pass(0);
  expect(batches_while_busy).toEqual([media_ids.slice(0, REFRESH_BATCH_IDS_MAX)]);
  expect(run.read_batches().at(-1)).toEqual([REFRESH_BATCH_IDS_MAX]);
});
