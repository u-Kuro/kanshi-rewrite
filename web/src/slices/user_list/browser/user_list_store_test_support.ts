// Helpers shared by the user list storage tests. Nothing outside the tests imports this file.
import { expect, it } from 'vitest';
import { open_versioned_store, create_named_store_runner, request_result, STORE_OPEN_STATUSES, TRANSACTION_MODES } from '../../../kernel';
import type { user_list_entry_record } from '../core/user_list_record';
import { USER_LIST_STATUSES } from '../core/user_list_statuses';
import {
  MAXIMUM_USER_SCORE,
  MINIMUM_USER_LIST_MEDIA_ID,
  USER_LIST_ENTRY_STORE_NAME,
  USER_LIST_STATE_KEY,
  USER_LIST_STATE_STORE_NAME,
} from '../core/user_list_storage_constants';
import { create_user_list_stores, read_user_list } from './user_list_store';

const LIST_EMPTY_DATABASE_VERSION = 0;
const LIST_TEST_DATABASE_VERSION = 1;
const LIST_TEST_DATABASE_PREFIX = 'user-list-store-test-';
const LIST_NOT_READY_MESSAGE = 'The user list database was expected to open';
const STRAY_LIST_VALUE = 1;
const LIST_FIRST_MEDIA_ID = 11;
const LIST_SECOND_MEDIA_ID = 22;
const LIST_THIRD_MEDIA_ID = 33;
const LIST_HIGH_SCORE = 85;
const LIST_MIDDLE_SCORE = 70;
const LIST_LONG_PROGRESS = 24;
const LIST_SHORT_PROGRESS = 19;
const LIST_READ_VOLUMES = 1 + 1;
const LIST_FIRST_UPDATED_AT = 1_700_000_000;
const LIST_SECOND_UPDATED_AT = 1_700_000_500;
const LIST_NEGATIVE_UPDATED_AT = -1;
const LIST_UNKNOWN_STATUS = 'WATCHING';

function build_list_entry(
  media_id: number,
  list_status: user_list_entry_record['list_status'],
  score: number,
  progress: number,
  progress_volumes = 0,
): user_list_entry_record {
  return { media_id, list_status, score, progress, progress_volumes };
}

export const LIST_FIRST_ENTRY = build_list_entry(LIST_FIRST_MEDIA_ID, USER_LIST_STATUSES.completed, LIST_HIGH_SCORE, LIST_LONG_PROGRESS, LIST_READ_VOLUMES);
export const LIST_SECOND_ENTRY = build_list_entry(LIST_SECOND_MEDIA_ID, USER_LIST_STATUSES.current, LIST_MIDDLE_SCORE, LIST_SHORT_PROGRESS);
export const LIST_THIRD_ENTRY = build_list_entry(LIST_THIRD_MEDIA_ID, USER_LIST_STATUSES.planning, 0, 0);

export const LIST_FIRST_STATE = { username: 'first_viewer', user_updated_at: LIST_FIRST_UPDATED_AT };
export const LIST_SECOND_STATE = { username: 'second_viewer', user_updated_at: LIST_SECOND_UPDATED_AT };

/** A state as it sits in the database: the caller's fields plus the fixed key. */
export function list_state_record_of(stored_state: typeof LIST_FIRST_STATE) {
  return { state_key: USER_LIST_STATE_KEY, ...stored_state };
}

/** Calls the store must refuse as a whole. Each pairs a state with entries, and one of the two is bad. */
export const REFUSED_LIST_REPLACEMENTS = [
  { label: 'a score above the maximum', state: LIST_FIRST_STATE, entries: [{ ...LIST_FIRST_ENTRY, score: MAXIMUM_USER_SCORE + 1 }] },
  { label: 'a status AniList does not offer', state: LIST_FIRST_STATE, entries: [{ ...LIST_FIRST_ENTRY, list_status: LIST_UNKNOWN_STATUS }] },
  { label: 'a media id below the minimum', state: LIST_FIRST_STATE, entries: [{ ...LIST_FIRST_ENTRY, media_id: MINIMUM_USER_LIST_MEDIA_ID - 1 }] },
  { label: 'two entries for one media id', state: LIST_FIRST_STATE, entries: [LIST_FIRST_ENTRY, { ...LIST_FIRST_ENTRY, progress: LIST_SHORT_PROGRESS }] },
  { label: 'a state without a user name', state: { user_updated_at: LIST_FIRST_UPDATED_AT }, entries: [LIST_FIRST_ENTRY] },
  { label: 'a state with a negative update time', state: { ...LIST_FIRST_STATE, user_updated_at: LIST_NEGATIVE_UPDATED_AT }, entries: [LIST_FIRST_ENTRY] },
] satisfies readonly { label: string; state: unknown; entries: unknown }[];

/** Stored shapes the read must refuse. The raw put bypasses the checks, like a damaged database would. */
export const CORRUPT_LIST_RECORDS = [
  { label: 'an entry with a score above the maximum', store_name: USER_LIST_ENTRY_STORE_NAME, raw_record: { ...LIST_FIRST_ENTRY, score: MAXIMUM_USER_SCORE + 1 } },
  { label: 'an entry with a status AniList does not offer', store_name: USER_LIST_ENTRY_STORE_NAME, raw_record: { ...LIST_FIRST_ENTRY, list_status: LIST_UNKNOWN_STATUS } },
  { label: 'an entry that carries a stray key', store_name: USER_LIST_ENTRY_STORE_NAME, raw_record: { ...LIST_FIRST_ENTRY, stray_key: STRAY_LIST_VALUE } },
  { label: 'a state with an empty user name', store_name: USER_LIST_STATE_STORE_NAME, raw_record: { ...list_state_record_of(LIST_FIRST_STATE), username: '' } },
];

let list_database_counter = 0;

export async function open_test_list_database(): Promise<IDBDatabase> {
  list_database_counter += 1;
  const opened_list_store = await open_versioned_store({
    database_name: `${LIST_TEST_DATABASE_PREFIX}${String(list_database_counter)}`,
    factory: indexedDB,
    schema_version: LIST_TEST_DATABASE_VERSION,
    steps: [{ from_version: LIST_EMPTY_DATABASE_VERSION, to_version: LIST_TEST_DATABASE_VERSION, run: create_user_list_stores }],
  });
  if (opened_list_store.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(LIST_NOT_READY_MESSAGE);
  }
  return opened_list_store.database;
}

/** A test that gets its own fresh database. */
export function list_database_test(list_test_title: string, list_test_body: (list_database: IDBDatabase) => Promise<void>): void {
  it(list_test_title, async () => {
    await list_test_body(await open_test_list_database());
  });
}

/** One test per case, each with its own fresh database. The title may use $label from the case. */
export function list_database_cases<list_case_shape extends { readonly label: string }>(
  list_cases_title: string,
  list_cases: readonly list_case_shape[],
  list_case_body: (list_database: IDBDatabase, list_case: list_case_shape) => PromiseLike<void>,
): void {
  it.each(list_cases)(list_cases_title, async (list_case) => {
    await list_case_body(await open_test_list_database(), list_case);
  });
}

export function put_raw_list_record(list_database: IDBDatabase, store_name: string, damaged_record: unknown): Promise<IDBValidKey> {
  return create_named_store_runner(store_name).run(list_database, TRANSACTION_MODES.write, (named_store) => request_result(named_store.put(damaged_record)));
}

export async function expect_stored_list(
  list_database: IDBDatabase,
  expected_state: ReturnType<typeof list_state_record_of> | null,
  expected_entries: readonly user_list_entry_record[],
): Promise<void> {
  expect(await read_user_list(list_database)).toEqual({ state: expected_state, entries: expected_entries });
}
