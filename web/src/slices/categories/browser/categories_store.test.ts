import 'fake-indexeddb/auto';
import { describe, it } from 'vitest';
import { add_category, delete_category, rename_category, reorder_categories } from './categories_store';
import {
  CATEGORY_IDS,
  CATEGORY_NAMES,
  expect_category_names,
  expect_positions_follow_list_order,
  expect_previous_sample_kept,
  expect_write_refused,
  open_previous_version_with_sample,
  open_upgraded_version,
  sample_database_name,
  SEEDED_CATEGORY_NAMES,
  seeded_database_test,
} from './categories_store_test_support';

const PADDED_NEW_NAME = '  Delta shelf  ';
const TRIMMED_NEW_NAME = 'Delta shelf';
const BLANK_NAME = '   ';
const UNKNOWN_CATEGORY_ID = 'category_unknown';
const REVERSED_CATEGORY_IDS = [CATEGORY_IDS.third, CATEGORY_IDS.first, CATEGORY_IDS.second];
const REVERSED_CATEGORY_NAMES = [CATEGORY_NAMES.third, CATEGORY_NAMES.first, CATEGORY_NAMES.second];
const MISMATCHED_ORDERS = [
  [CATEGORY_IDS.first, CATEGORY_IDS.second],
  [CATEGORY_IDS.first, CATEGORY_IDS.first, CATEGORY_IDS.second],
];

describe('categories storage', () => {
  seeded_database_test('lists categories by explicit position in the order they were added', async (database) => {
    await expect_category_names(database, SEEDED_CATEGORY_NAMES);
    await expect_positions_follow_list_order(database);
  });

  seeded_database_test('keeps a new order after reorder and refuses ids that are not the stored set', async (database) => {
    await reorder_categories(database, REVERSED_CATEGORY_IDS);
    await expect_category_names(database, REVERSED_CATEGORY_NAMES);
    for (const mismatched_order of MISMATCHED_ORDERS) {
      await expect_write_refused(reorder_categories(database, mismatched_order));
    }
    await expect_category_names(database, REVERSED_CATEGORY_NAMES);
  });

  seeded_database_test('renames with trimming, deletes, and refuses to delete the last category', async (database) => {
    await rename_category(database, CATEGORY_IDS.second, PADDED_NEW_NAME);
    await expect_write_refused(rename_category(database, CATEGORY_IDS.second, BLANK_NAME));
    await expect_write_refused(rename_category(database, UNKNOWN_CATEGORY_ID, TRIMMED_NEW_NAME));
    await delete_category(database, CATEGORY_IDS.first);
    await delete_category(database, CATEGORY_IDS.third);
    await expect_write_refused(delete_category(database, CATEGORY_IDS.second));
    await expect_category_names(database, [TRIMMED_NEW_NAME]);
  });

  seeded_database_test('refuses a category id that is already stored', async (database) => {
    const duplicate_add = add_category({ database, category_id: CATEGORY_IDS.first, name: TRIMMED_NEW_NAME });
    await expect_write_refused(duplicate_add);
    await expect_category_names(database, SEEDED_CATEGORY_NAMES);
  });

  it('adds the categories store to a stored database of the previous version and keeps its data', async () => {
    const stored_database_name = sample_database_name();
    const previous_database = await open_previous_version_with_sample(stored_database_name);
    previous_database.close();
    const upgraded_database = await open_upgraded_version(stored_database_name);
    await expect_previous_sample_kept(upgraded_database);
    await add_category({ database: upgraded_database, category_id: CATEGORY_IDS.first, name: CATEGORY_NAMES.first });
    await expect_category_names(upgraded_database, [CATEGORY_NAMES.first]);
  });
});
