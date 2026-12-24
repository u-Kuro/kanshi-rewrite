import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { request_result } from '../../../kernel';
import { add_category, create_categories_stores, read_category_list } from '../../categories';
import { create_category_visibility_actions } from '../browser/category_visibility_actions';
import { press_details_footer } from './media_details_body_test_support';
import { make_details } from './media_ui_test_support';

const TEST_DATABASE_NAME = 'media_details_visibility';
const CHOSEN_CATEGORY = { category_id: 'category_chosen', name: 'Chosen shelf' };
const OTHER_CATEGORY = { category_id: 'category_other', name: 'Other shelf' };
const PRESSED_MEDIA_ID = 4242;

async function open_two_category_database(): Promise<IDBDatabase> {
  const open_request = indexedDB.open(TEST_DATABASE_NAME);
  open_request.addEventListener('upgradeneeded', () => {
    create_categories_stores(open_request.result);
  });
  const database = await request_result(open_request);
  await add_category({ database, ...CHOSEN_CATEGORY });
  await add_category({ database, ...OTHER_CATEGORY });
  return database;
}

/** The hidden media ids of the chosen category and of the other one, in that order, once the stored records match. */
async function expect_hidden_media_ids(database: IDBDatabase, expected_ids: readonly (readonly number[])[]): Promise<void> {
  await vi.waitFor(async () => {
    const category_records = await read_category_list(database);
    expect(category_records.map((category_record) => category_record.hidden_media_ids)).toEqual(expected_ids);
  });
}

it('hides and shows an entry only in the chosen category', async () => {
  const database = await open_two_category_database();
  const visibility_actions = create_category_visibility_actions(database, CHOSEN_CATEGORY.category_id);
  function press_footer_for(hidden_media_ids: readonly number[]): void {
    press_details_footer({
      details: make_details({ media_id: PRESSED_MEDIA_ID }, hidden_media_ids),
      on_hide: (pressed_media_id) => {
        void visibility_actions.hide_media(pressed_media_id);
      },
      on_show: (pressed_media_id) => {
        void visibility_actions.show_media(pressed_media_id);
      },
    });
  }
  press_footer_for([]);
  await expect_hidden_media_ids(database, [[PRESSED_MEDIA_ID], []]);
  press_footer_for([PRESSED_MEDIA_ID]);
  await expect_hidden_media_ids(database, [[], []]);
});
