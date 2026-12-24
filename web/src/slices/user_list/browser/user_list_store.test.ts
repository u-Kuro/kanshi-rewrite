import 'fake-indexeddb/auto';
import { describe, expect } from 'vitest';
import { read_user_list, replace_user_list, put_user_list_entry } from './user_list_store';
import {
  CORRUPT_LIST_RECORDS,
  expect_stored_list,
  LIST_FIRST_ENTRY,
  LIST_FIRST_STATE,
  LIST_SECOND_ENTRY,
  LIST_SECOND_STATE,
  LIST_THIRD_ENTRY,
  list_database_cases,
  list_database_test,
  list_state_record_of,
  put_raw_list_record,
  REFUSED_LIST_REPLACEMENTS,
} from './user_list_store_test_support';

const SAVED_FIRST_ENTRY = { ...LIST_FIRST_ENTRY, progress_volumes: LIST_FIRST_ENTRY.progress };
const OTHER_USERNAME = `${LIST_SECOND_STATE.username}_other`;

async function save_over_second_list(list_database: IDBDatabase, expected_username: string): Promise<boolean> {
  await replace_user_list(list_database, LIST_SECOND_STATE, [LIST_FIRST_ENTRY]);
  return put_user_list_entry(list_database, SAVED_FIRST_ENTRY, expected_username);
}

describe('user list store', () => {
  list_database_test('reads a database nothing was stored in as no state and no entries', async (list_database) => {
    await expect_stored_list(list_database, null, []);
  });

  list_database_test('stores the state and the entries and reads them back in media id order', async (list_database) => {
    await replace_user_list(list_database, LIST_FIRST_STATE, [LIST_SECOND_ENTRY, LIST_FIRST_ENTRY]);
    await expect_stored_list(list_database, list_state_record_of(LIST_FIRST_STATE), [LIST_FIRST_ENTRY, LIST_SECOND_ENTRY]);
  });

  list_database_test('replaces the whole list, so entries missing from the new list are gone', async (list_database) => {
    const earlier_entries = [LIST_FIRST_ENTRY, LIST_SECOND_ENTRY];
    await replace_user_list(list_database, LIST_FIRST_STATE, earlier_entries);
    await replace_user_list(list_database, LIST_SECOND_STATE, [LIST_THIRD_ENTRY]);
    await expect_stored_list(list_database, list_state_record_of(LIST_SECOND_STATE), [LIST_THIRD_ENTRY]);
  });

  list_database_test('writes a saved entry over the stored entry of the same media and keeps the others', async (list_database) => {
    await expect(save_over_second_list(list_database, LIST_SECOND_STATE.username)).resolves.toBe(true);
    await expect_stored_list(list_database, list_state_record_of(LIST_SECOND_STATE), [SAVED_FIRST_ENTRY]);
  });

  list_database_test('writes no saved entry over the list of another user', async (list_database) => {
    await expect(save_over_second_list(list_database, OTHER_USERNAME)).resolves.toBe(false);
    await expect_stored_list(list_database, list_state_record_of(LIST_SECOND_STATE), [LIST_FIRST_ENTRY]);
  });

  list_database_test('writes no saved entry while no list is stored', async (list_database) => {
    await expect(put_user_list_entry(list_database, LIST_FIRST_ENTRY, LIST_FIRST_STATE.username)).resolves.toBe(false);
    await expect(read_user_list(list_database)).resolves.toHaveProperty('entries', []);
  });

  list_database_cases('refuses to read $label', CORRUPT_LIST_RECORDS, async (list_database, corrupt_case) => {
    await put_raw_list_record(list_database, corrupt_case.store_name, corrupt_case.raw_record);
    await expect(read_user_list(list_database)).rejects.toThrow();
  });

  list_database_cases('refuses $label and keeps the stored list', REFUSED_LIST_REPLACEMENTS, async (list_database, refused_replacement) => {
    await replace_user_list(list_database, LIST_FIRST_STATE, [LIST_FIRST_ENTRY]);
    await expect(replace_user_list(list_database, refused_replacement.state, refused_replacement.entries)).rejects.toThrow();
    await expect_stored_list(list_database, list_state_record_of(LIST_FIRST_STATE), [LIST_FIRST_ENTRY]);
  });
});
