import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { CATALOG_STORE_KINDS, read_media_entry, upsert_into_active_catalog } from '../../catalog';
import { import_entries_and_details_and_flip } from '../../catalog/browser/catalog_store_test_support';
import { VALID_MEDIA_ENTRY_RECORD } from '../../catalog/core/media_entry_fixtures_test_support';
import { read_user_list, replace_user_list } from '../../user_list';
import { LIST_FIRST_ENTRY, LIST_FIRST_STATE, LIST_SECOND_ENTRY, LIST_SECOND_STATE } from '../../user_list/browser/user_list_store_test_support';
import { ENTRY_REFRESH_FETCH_KIND } from '../core/entry_refresh_constants';
import type { refreshed_entries } from '../core/entry_refresh_fetch';
import { write_entry_refresh } from './entry_refresh_write';
import { open_empty_library_database } from './media_library_test_support';

const REFRESHED_MEDIA_ID = VALID_MEDIA_ENTRY_RECORD.media_id;
const REMOVED_MEDIA_ID = 900_001;
const UNKNOWN_MEDIA_ID = 900_002;
const REFRESHED_POPULARITY = VALID_MEDIA_ENTRY_RECORD.popularity + 1;
const UNREADABLE_STORED_VALUE = 'a stored value that is no entry';

const REFRESHED_FIELDS = { weighted_score: null, popularity: REFRESHED_POPULARITY };
const REFRESHED_PATCH = {
  media_id: REFRESHED_MEDIA_ID,
  release_status: VALID_MEDIA_ENTRY_RECORD.release_status,
  episodes: VALID_MEDIA_ENTRY_RECORD.episodes,
  chapters: VALID_MEDIA_ENTRY_RECORD.chapters,
  volumes: VALID_MEDIA_ENTRY_RECORD.volumes,
  ...REFRESHED_FIELDS,
};
const ADDED_LIST_ENTRY = { ...LIST_SECOND_ENTRY, media_id: REFRESHED_MEDIA_ID };
const REMOVED_LIST_ENTRY = { ...LIST_FIRST_ENTRY, media_id: REMOVED_MEDIA_ID };
const REFRESH_ANSWER: refreshed_entries = {
  fetch_kind: ENTRY_REFRESH_FETCH_KIND.refreshed,
  patches: [REFRESHED_PATCH, { ...REFRESHED_PATCH, media_id: UNKNOWN_MEDIA_ID }],
  list_entries: [ADDED_LIST_ENTRY],
  unlisted_media_ids: [REMOVED_MEDIA_ID],
};

async function open_stored_library(): Promise<IDBDatabase> {
  const database = await open_empty_library_database();
  await import_entries_and_details_and_flip(database, [VALID_MEDIA_ENTRY_RECORD], []);
  await replace_user_list(database, LIST_FIRST_STATE, [REMOVED_LIST_ENTRY]);
  return database;
}

async function expect_stored(database: IDBDatabase, media_entry: unknown, list_entries: unknown[]): Promise<void> {
  expect(await read_media_entry(database, REFRESHED_MEDIA_ID)).toStrictEqual(media_entry);
  expect((await read_user_list(database)).entries).toStrictEqual(list_entries);
}

/** Writes the answer over a freshly stored library and checks the patched entry and the list that must result. */
async function write_answer_and_expect(signed_in_username: string | null, list_entries: unknown[]): Promise<IDBDatabase> {
  const database = await open_stored_library();
  await write_entry_refresh(database, REFRESH_ANSWER, signed_in_username);
  await expect_stored(database, { ...VALID_MEDIA_ENTRY_RECORD, ...REFRESHED_FIELDS }, list_entries);
  return database;
}

test('a refresh answer patches stored entries, adds and removes list entries, and creates no catalog entry', async () => {
  const database = await write_answer_and_expect(LIST_FIRST_STATE.username, [ADDED_LIST_ENTRY]);

  expect(await read_media_entry(database, UNKNOWN_MEDIA_ID)).toBeUndefined();
});

test.each([
  { case_label: 'another user is signed in', signed_in_username: LIST_SECOND_STATE.username },
  { case_label: 'nobody is signed in', signed_in_username: null },
])('the stored list stays as it is when $case_label', async ({ signed_in_username }) => {
  await write_answer_and_expect(signed_in_username, [REMOVED_LIST_ENTRY]);
});

test('one unreadable stored entry leaves the catalog and the list unchanged', async () => {
  const database = await open_stored_library();
  const unreadable_record = { media_id: UNKNOWN_MEDIA_ID, value: UNREADABLE_STORED_VALUE };
  await upsert_into_active_catalog(database, [{ store_kind: CATALOG_STORE_KINDS.entries, records: [unreadable_record] }]);

  await expect(write_entry_refresh(database, REFRESH_ANSWER, LIST_FIRST_STATE.username)).rejects.toThrow();

  await expect_stored(database, VALID_MEDIA_ENTRY_RECORD, [REMOVED_LIST_ENTRY]);
});
