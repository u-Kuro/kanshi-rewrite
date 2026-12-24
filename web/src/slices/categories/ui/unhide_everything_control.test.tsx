import 'fake-indexeddb/auto';
import { expect, vi } from 'vitest';
import type { label_key } from '../../../kernel';
import { query_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { hide_media_in_category } from '../browser/categories_store';
import { CATEGORY_IDS, expect_hidden_media_ids, FIRST_MEDIA_ID, SECOND_MEDIA_ID } from '../browser/categories_store_test_support';
import { category_view_test, press_labelled_button } from './category_list_test_support';
import { UnhideEverythingControl } from './unhide_everything_control';

function render_control(database: IDBDatabase) {
  return <UnhideEverythingControl database={database} />;
}

async function hide_one_entry_in_two_categories(database: IDBDatabase): Promise<void> {
  await hide_media_in_category(database, CATEGORY_IDS.first, FIRST_MEDIA_ID);
  await hide_media_in_category(database, CATEGORY_IDS.second, SECOND_MEDIA_ID);
}

async function expect_hidden_lists(database: IDBDatabase, first_ids: readonly number[], second_ids: readonly number[]): Promise<void> {
  await vi.waitFor(async () => {
    await expect_hidden_media_ids(database, CATEGORY_IDS.first, first_ids);
    await expect_hidden_media_ids(database, CATEGORY_IDS.second, second_ids);
  });
}

async function expect_button_shown(parent_element: ParentNode, button_label: label_key, is_shown: boolean): Promise<void> {
  await vi.waitFor(() => {
    expect(query_labelled_button(parent_element, button_label) !== undefined).toBe(is_shown);
  });
}

category_view_test('Cancel leaves every hidden list as it was', render_control, async ({ database, container_element }) => {
  await hide_one_entry_in_two_categories(database);
  press_labelled_button(container_element, 'unhide_everything');
  expect(query_labelled_button(container_element, 'confirm_action')).toBeDefined();
  press_labelled_button(container_element, 'cancel_action');
  await expect_button_shown(container_element, 'unhide_everything', true);
  await expect_hidden_lists(database, [FIRST_MEDIA_ID], [SECOND_MEDIA_ID]);
});

category_view_test('Confirm clears every hidden list and Undo puts them back', render_control, async ({ database, container_element }) => {
  await hide_one_entry_in_two_categories(database);
  press_labelled_button(container_element, 'unhide_everything');
  press_labelled_button(container_element, 'confirm_action');
  await expect_hidden_lists(database, [], []);
  await expect_button_shown(container_element, 'undo_action', true);
  press_labelled_button(container_element, 'undo_action');
  await expect_hidden_lists(database, [FIRST_MEDIA_ID], [SECOND_MEDIA_ID]);
  await expect_button_shown(container_element, 'undo_action', false);
});

category_view_test('With nothing hidden Confirm offers no Undo', render_control, async ({ container_element }) => {
  press_labelled_button(container_element, 'unhide_everything');
  press_labelled_button(container_element, 'confirm_action');
  await expect_button_shown(container_element, 'unhide_everything', true);
  expect(query_labelled_button(container_element, 'undo_action')).toBeUndefined();
});
