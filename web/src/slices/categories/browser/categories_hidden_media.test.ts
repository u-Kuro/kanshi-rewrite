import 'fake-indexeddb/auto';
import { describe } from 'vitest';
import {
  hide_media_in_category,
  restore_hidden_snapshot,
  show_media_in_category,
  unhide_all_in_category,
  unhide_everything,
} from './categories_store';
import {
  ALL_MEDIA_IDS,
  CATEGORY_IDS,
  expect_hidden_media_ids,
  expect_hidden_media_lists,
  expect_snapshot_category_ids,
  expect_write_refused,
  FIRST_MEDIA_ID,
  hidden_sample_database_test,
  hide_media_ids,
  LATER_MEDIA_ID,
  SECOND_MEDIA_ID,
  seeded_database_test,
} from './categories_store_test_support';
import type { hidden_media_lists } from './categories_store_test_support';

const INVALID_MEDIA_ID = 0;
const SECOND_AND_THIRD_HIDDEN_LISTS: hidden_media_lists = [[SECOND_MEDIA_ID], []];
const HIDDEN_LISTS = {
  sample: [ALL_MEDIA_IDS, ...SECOND_AND_THIRD_HIDDEN_LISTS],
  first_unhidden: [[], ...SECOND_AND_THIRD_HIDDEN_LISTS],
  all_unhidden: [[], [], []],
  later_added: [[...ALL_MEDIA_IDS, LATER_MEDIA_ID], ...SECOND_AND_THIRD_HIDDEN_LISTS],
} satisfies Record<string, hidden_media_lists>;

describe('hidden media in categories', () => {
  seeded_database_test('keeps one hidden list per category, without duplicates and in ascending order', async (database) => {
    await hide_media_ids(database, CATEGORY_IDS.first, [SECOND_MEDIA_ID, FIRST_MEDIA_ID, FIRST_MEDIA_ID]);
    await expect_hidden_media_ids(database, CATEGORY_IDS.first, [FIRST_MEDIA_ID, SECOND_MEDIA_ID]);
    await expect_hidden_media_ids(database, CATEGORY_IDS.second, []);
    await show_media_in_category(database, CATEGORY_IDS.first, FIRST_MEDIA_ID);
    await expect_hidden_media_ids(database, CATEGORY_IDS.first, [SECOND_MEDIA_ID]);
    await expect_write_refused(hide_media_in_category(database, CATEGORY_IDS.first, INVALID_MEDIA_ID));
  });

  hidden_sample_database_test('unhide all in one category returns a snapshot and undo restores the hidden list', async (database) => {
    const first_category_snapshot = await unhide_all_in_category(database, CATEGORY_IDS.first);
    await expect_hidden_media_lists(database, HIDDEN_LISTS.first_unhidden);
    await restore_hidden_snapshot(database, first_category_snapshot);
    await expect_hidden_media_lists(database, HIDDEN_LISTS.sample);
  });

  hidden_sample_database_test('unhide everything snapshots only the lists that held entries and undo keeps later hides', async (database) => {
    const everything_snapshot = await unhide_everything(database);
    expect_snapshot_category_ids(everything_snapshot, [CATEGORY_IDS.first, CATEGORY_IDS.second]);
    await expect_hidden_media_lists(database, HIDDEN_LISTS.all_unhidden);
    await hide_media_ids(database, CATEGORY_IDS.first, [LATER_MEDIA_ID]);
    await restore_hidden_snapshot(database, everything_snapshot);
    await expect_hidden_media_lists(database, HIDDEN_LISTS.later_added);
  });
});
