import { flush } from 'solid-js';
import { expect, test, vi } from 'vitest';
import { MEDIA_PAGE_FETCH_KIND } from '../slices/catalog';
import { read_recommendations } from '../slices/recommendations';
import { SLICE_OPERATIONS, UPDATE_RUN_RESULT_KINDS } from '../slices/update_runner';
import { USER_LIST_FETCH_KIND } from '../slices/user_list';
import { HOME_VIEWER_NAME, BARE_SUMMARY, open_home_database, open_home_database_with_list, sign_in, SIGNED_IN_ACCESS_TOKEN } from './home_test_support';
import { create_update_runs } from './update_runs';

const EMPTY_BUILD = { summary: BARE_SUMMARY, rankings: [], records: [], title_items: [], pool_contents: [] };
const LISTED_USER_NAME = 'someone';
const ONE_DAY_MILLISECONDS = 86_400_000;
/** A day from now, long after the one-hour test token has expired. */
const AFTER_THE_SESSION_MILLISECONDS = Date.now() + ONE_DAY_MILLISECONDS;

async function run_once(database: IDBDatabase, now_milliseconds = 0) {
  const refresh_user_list = vi.fn().mockResolvedValue({ fetch_kind: USER_LIST_FETCH_KIND.complete });
  const announce_data_change = vi.fn();
  const updates = create_update_runs({
    database,
    pipeline: { send_request: vi.fn() },
    create_worker: vi.fn(),
    history_storage: { read_text: () => null, write_text: vi.fn() },
    run_exclusively: (work) => work(),
    write_log: vi.fn(),
    read_clock_milliseconds: () => now_milliseconds,
    announce_data_change,
    operations: {
      ...SLICE_OPERATIONS,
      update_catalog: vi.fn().mockResolvedValue({ fetch_kind: MEDIA_PAGE_FETCH_KIND.rebuild_needed }),
      build_catalog_locally: vi.fn().mockResolvedValue(undefined),
      refresh_user_list,
      start_recommendation_build: vi.fn().mockReturnValue({ result: Promise.resolve(EMPTY_BUILD), cancel: vi.fn() }),
    },
  });
  const run_result = await updates.run_now();
  flush();
  expect(run_result).toEqual({ result_kind: UPDATE_RUN_RESULT_KINDS.completed });
  expect(updates.state().is_running).toBe(false);
  expect(announce_data_change).toHaveBeenCalledOnce();
  return refresh_user_list;
}

test('a run without a user name leaves the list alone and stores the recommendations', async () => {
  const database = await open_home_database();
  expect(await run_once(database)).not.toHaveBeenCalled();
  expect((await read_recommendations(database)).summary).not.toBeNull();
});

async function expect_list_read(database: IDBDatabase, now_milliseconds: number, user_name: string, access_token: string | null): Promise<void> {
  const refresh_user_list = await run_once(database, now_milliseconds);
  expect(refresh_user_list).toHaveBeenCalledWith(database, expect.objectContaining({ user_name, access_token }));
}

test('a run refreshes the list stored last', async () => {
  const database = await open_home_database_with_list(LISTED_USER_NAME);
  await expect_list_read(database, 0, LISTED_USER_NAME, null);
});

test('a run sends the token for the signed-in list only while the session is live', async () => {
  const database = await open_home_database();
  await sign_in(database);
  await expect_list_read(database, 0, HOME_VIEWER_NAME, SIGNED_IN_ACCESS_TOKEN);
  await expect_list_read(database, AFTER_THE_SESSION_MILLISECONDS, HOME_VIEWER_NAME, null);
});
