import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { MILLISECONDS_PER_SECOND, RESPONSE_CLASS_AUTHENTICATION_FAILED } from '../kernel';
import { answered_of, failed_of } from '../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { AIRING_QUERY_VARIABLE, AIRING_WINDOW_AHEAD_SECONDS, read_airing_rows } from '../slices/airing';
import { create_airing_refreshing } from './airing_refreshing';
import { AIRING_ANSWER, create_refreshing_inputs, open_home_database, type scripted_outcome } from './home_test_support';

const NOW_SECONDS = 1000;
const FIXTURE_SCHEDULE_ID = 1;

const expect_nothing_stored = (refresh_airing_window: () => Promise<boolean>) => expect(refresh_airing_window()).resolves.toBe(false);

async function create_refresh_setup(outcome: scripted_outcome) {
  const { inputs, send_request, on_log } = create_refreshing_inputs(await open_home_database(), outcome, () => NOW_SECONDS * MILLISECONDS_PER_SECOND);
  return { database: inputs.database, send_request, on_log, refresh_airing_window: create_airing_refreshing(inputs) };
}

test('an old window is fetched once, and then not again while it is fresh', async () => {
  const { database, send_request, refresh_airing_window } = await create_refresh_setup(answered_of(AIRING_ANSWER));
  await expect(Promise.all([refresh_airing_window(), refresh_airing_window()])).resolves.toEqual([true, true]);
  await expect_nothing_stored(refresh_airing_window);
  expect(send_request).toHaveBeenCalledTimes(1);
  expect(send_request.mock.calls[0]?.[0].query_variables).toMatchObject({ [AIRING_QUERY_VARIABLE.airing_before]: NOW_SECONDS + AIRING_WINDOW_AHEAD_SECONDS });
  expect((await read_airing_rows(database)).map((row) => row.schedule_id)).toEqual([FIXTURE_SCHEDULE_ID]);
});

test('a failed fetch stores nothing and only reaches the log', async () => {
  const { database, on_log, refresh_airing_window } = await create_refresh_setup(failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED));
  await expect_nothing_stored(refresh_airing_window);
  await expect(read_airing_rows(database)).resolves.toEqual([]);
  expect(on_log).toHaveBeenCalledTimes(1);
});
