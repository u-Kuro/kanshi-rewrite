import 'fake-indexeddb/auto';
import { expect } from 'vitest';
import { add_category, read_category_list } from './categories_store';
import {
  CATEGORY_IDS,
  FIRST_MEDIA_ID,
  SECOND_MEDIA_ID,
  expect_hidden_media_ids,
  expect_write_refused,
  hide_media_ids,
  seeded_database_test,
} from './categories_store_test_support';

const COPY_CATEGORY_ID = 'category_copy';
const COPY_CATEGORY_NAME = 'Alpha shelf Copy';
const SOURCE_HIDDEN_MEDIA_IDS = [FIRST_MEDIA_ID, SECOND_MEDIA_ID];
const INVALID_HIDDEN_MEDIA_IDS = [-1];

async function add_copy_category(database: IDBDatabase, hidden_media_ids: readonly number[]): Promise<void> {
  await add_category({ database, category_id: COPY_CATEGORY_ID, name: COPY_CATEGORY_NAME, hidden_media_ids });
}

seeded_database_test('adds a category that starts with the given hidden media ids and leaves the source alone', async (database) => {
  await hide_media_ids(database, CATEGORY_IDS.second, SOURCE_HIDDEN_MEDIA_IDS);
  await add_copy_category(database, SOURCE_HIDDEN_MEDIA_IDS);
  await expect_hidden_media_ids(database, COPY_CATEGORY_ID, SOURCE_HIDDEN_MEDIA_IDS);
  await expect_hidden_media_ids(database, CATEGORY_IDS.second, SOURCE_HIDDEN_MEDIA_IDS);
});

seeded_database_test('adds a category with no hidden media ids when none are given', async (database) => {
  await add_category({ database, category_id: COPY_CATEGORY_ID, name: COPY_CATEGORY_NAME });
  await expect_hidden_media_ids(database, COPY_CATEGORY_ID, []);
});

seeded_database_test('refuses invalid hidden media ids and stores nothing', async (database) => {
  const category_list_before = await read_category_list(database);
  await expect_write_refused(add_copy_category(database, INVALID_HIDDEN_MEDIA_IDS));
  expect(await read_category_list(database)).toEqual(category_list_before);
});
