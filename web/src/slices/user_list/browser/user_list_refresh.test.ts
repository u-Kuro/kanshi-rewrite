import 'fake-indexeddb/auto';
import { describe, expect } from 'vitest';
import { OUTCOME_OUTAGE_RETRIES_EXHAUSTED } from '../../../kernel';
import type { pipeline_outcome } from '../../../kernel';
import { USER_LIST_FAILURE_KIND, USER_LIST_FETCH_KIND } from '../core/user_list_chunk_fetch_constants';
import { raw_chunk_of, raw_status_list_of } from '../core/user_list_chunk_test_support';
import { answered_of, failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import type { user_list_entry_record } from '../core/user_list_record';
import { refresh_user_list } from './user_list_refresh';
import { replace_user_list } from './user_list_store';
import {
  expect_stored_list,
  LIST_FIRST_ENTRY,
  LIST_FIRST_STATE,
  LIST_SECOND_ENTRY,
  LIST_THIRD_ENTRY,
  list_database_cases,
  list_database_test,
  list_state_record_of,
} from './user_list_store_test_support';
import type { user_list_fetch_options } from '../core/user_list_chunk_fetch';

const REFRESH_USER_NAME = 'refresh_viewer';
const REFRESH_ENTRIES_PER_CHUNK = 50;
const REFRESHED_UPDATED_AT = 1700000300;

const KEPT_LIST_REFRESH_CASES = [
  {
    label: 'a second list that fails after the first was read',
    scripted_outcomes: [last_chunk_outcome_of(LIST_FIRST_ENTRY), failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED)],
    expected_settlement: { status: 'fulfilled', value: { fetch_kind: USER_LIST_FETCH_KIND.failed, failure_kind: USER_LIST_FAILURE_KIND.request_failed } },
  },
  {
    label: 'a media id that both lists hold',
    scripted_outcomes: [last_chunk_outcome_of(LIST_FIRST_ENTRY), last_chunk_outcome_of(LIST_FIRST_ENTRY)],
    expected_settlement: { status: 'rejected' },
  },
] as const;

function last_chunk_outcome_of(entry_record: user_list_entry_record): pipeline_outcome {
  return answered_of(raw_chunk_of(false, [raw_status_list_of(entry_record)], REFRESHED_UPDATED_AT));
}

function refresh_with_outcomes(
  list_database: IDBDatabase,
  scripted_outcomes: readonly pipeline_outcome[],
  overrides: Partial<user_list_fetch_options> = {},
) {
  return refresh_user_list(list_database, {
    pipeline: scripted_pipeline_of(scripted_outcomes),
    user_name: REFRESH_USER_NAME,
    access_token: null,
    entries_per_chunk: REFRESH_ENTRIES_PER_CHUNK,
    log_error_messages: () => undefined,
    ...overrides,
  });
}

function store_earlier_list(list_database: IDBDatabase): Promise<void> {
  return replace_user_list(list_database, LIST_FIRST_STATE, [LIST_THIRD_ENTRY]);
}

function expect_earlier_list_kept(list_database: IDBDatabase): Promise<void> {
  return expect_stored_list(list_database, list_state_record_of(LIST_FIRST_STATE), [LIST_THIRD_ENTRY]);
}

describe('user list refresh', () => {
  list_database_test('replaces the stored list and its state when both lists were read completely', async (list_database) => {
    await store_earlier_list(list_database);
    const refresh_result = await refresh_with_outcomes(list_database, [last_chunk_outcome_of(LIST_FIRST_ENTRY), last_chunk_outcome_of(LIST_SECOND_ENTRY)]);
    expect(refresh_result.fetch_kind).toBe(USER_LIST_FETCH_KIND.complete);
    await expect_stored_list(
      list_database,
      list_state_record_of({ username: REFRESH_USER_NAME, user_updated_at: REFRESHED_UPDATED_AT }),
      [LIST_FIRST_ENTRY, LIST_SECOND_ENTRY],
    );
  });

  list_database_cases('keeps the stored list for $label', KEPT_LIST_REFRESH_CASES, async (list_database, refresh_case) => {
    await store_earlier_list(list_database);
    const [settled_refresh] = await Promise.allSettled([refresh_with_outcomes(list_database, refresh_case.scripted_outcomes)]);
    expect(settled_refresh).toMatchObject(refresh_case.expected_settlement);
    await expect_earlier_list_kept(list_database);
  });
});

describe('cancelling a user list refresh', () => {
  list_database_test('rejects and keeps the stored list when cancelled while reading', async (list_database) => {
    await store_earlier_list(list_database);
    const controller = new AbortController();
    const scripted = scripted_pipeline_of([last_chunk_outcome_of(LIST_FIRST_ENTRY), last_chunk_outcome_of(LIST_SECOND_ENTRY)]);
    const cancelling_pipeline: user_list_fetch_options['pipeline'] = {
      send_request: (request) => {
        controller.abort();
        return scripted.send_request(request);
      },
    };
    const refresh = refresh_with_outcomes(list_database, [], { pipeline: cancelling_pipeline, signal: controller.signal });
    await expect(refresh).rejects.toBe(controller.signal.reason);
    await expect_earlier_list_kept(list_database);
  });
});
