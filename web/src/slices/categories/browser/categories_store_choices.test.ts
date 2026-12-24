import 'fake-indexeddb/auto';
import { expect } from 'vitest';
import { create_default_media_filters, SORT_DIRECTION_ASCENDING, SORT_KEY_TRENDING } from '../../../kernel';
import { read_category_list, set_category_media_filters, set_category_sort_choice } from './categories_store';
import { CATEGORY_IDS, seeded_database_test } from './categories_store_test_support';

seeded_database_test('the filters and sort of one category are read back and leave the others alone', async (database) => {
  const chosen_filters = create_default_media_filters();
  chosen_filters.title.needle = 'harbor';
  const chosen_sort = { sort_key: SORT_KEY_TRENDING, sort_direction: SORT_DIRECTION_ASCENDING } as const;
  await set_category_media_filters(database, CATEGORY_IDS.first, chosen_filters);
  await set_category_sort_choice(database, CATEGORY_IDS.first, chosen_sort);
  const [changed_record, untouched_record] = await read_category_list(database);
  expect(changed_record?.media_filters).toEqual(chosen_filters);
  expect(changed_record?.sort_choice).toEqual(chosen_sort);
  expect(untouched_record?.media_filters).toBeUndefined();
  expect(untouched_record?.sort_choice).toBeUndefined();
});
