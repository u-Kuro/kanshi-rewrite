import 'fake-indexeddb/auto';
import { expect } from 'vitest';
import { resolve_label } from '../../../kernel';
import { hide_media_in_category, read_category_list } from '../browser/categories_store';
import { SEEDED_CATEGORY_NAMES } from '../browser/categories_store_test_support';
import {
  CREATED_CATEGORY_ID,
  category_list_test,
  delete_listed_category,
  expect_alert_text,
  expect_listed_names,
  find_create_form_input,
  find_labelled_button,
  find_name_input,
  list_item_at,
  press_labelled_button,
  press_reorder_then_move,
  read_category_id_at,
  read_listed_names,
  read_stored_names,
  type_into,
} from './category_list_test_support';

const TYPED_NEW_NAME = '  Delta shelf  ';
const TRIMMED_NEW_NAME = 'Delta shelf';
const BLANK_NAME = '   ';
const RENAMED_LIST_POSITION = 1;
const FIRST_LIST_POSITION = 0;
const SECOND_LIST_POSITION = 1;
const THIRD_LIST_POSITION = 2;
const DELETED_LIST_POSITION = 2;
const HIDDEN_MEDIA_ID = 4242;
const ONE_DELETED_COUNT = 1;
const TWO_DELETED_COUNT = 2;
const RENAMED_NAME = 'Echo shelf';
const UNSAVED_NAME = 'Never saved';

category_list_test('lists the categories in stored order', async ({ container_element }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
});

category_list_test('creates a category at the end from the typed name and clears the input', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  type_into(find_create_form_input(container_element), TYPED_NEW_NAME);
  press_labelled_button(container_element, 'create_category');
  await expect_listed_names(container_element, [...SEEDED_CATEGORY_NAMES, TRIMMED_NEW_NAME]);
  expect(find_create_form_input(container_element).value).toBe('');
  const stored_records = await read_category_list(database);
  expect(stored_records.at(-1)).toMatchObject({ category_id: CREATED_CATEGORY_ID, name: TRIMMED_NEW_NAME });
});

category_list_test('does not create a category from a blank name', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  type_into(find_create_form_input(container_element), BLANK_NAME);
  press_labelled_button(container_element, 'create_category');
  expect(read_listed_names(container_element)).toEqual(SEEDED_CATEGORY_NAMES);
  expect(await read_category_list(database)).toHaveLength(SEEDED_CATEGORY_NAMES.length);
});

category_list_test('renames one category in place and stores the new name', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  press_labelled_button(list_item_at(container_element, RENAMED_LIST_POSITION), 'rename_category');
  const rename_input = find_name_input(list_item_at(container_element, RENAMED_LIST_POSITION));
  expect(rename_input.value).toBe(SEEDED_CATEGORY_NAMES[RENAMED_LIST_POSITION]);
  type_into(rename_input, RENAMED_NAME);
  press_labelled_button(list_item_at(container_element, RENAMED_LIST_POSITION), 'save_entry');
  const expected_names = SEEDED_CATEGORY_NAMES.map((seeded_name, list_position) => (list_position === RENAMED_LIST_POSITION ? RENAMED_NAME : seeded_name));
  await expect_listed_names(container_element, expected_names);
  expect((await read_category_list(database)).map((stored_record) => stored_record.name)).toEqual(expected_names);
});

category_list_test('cancelling a rename keeps the old name', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  press_labelled_button(list_item_at(container_element, RENAMED_LIST_POSITION), 'rename_category');
  type_into(find_name_input(list_item_at(container_element, RENAMED_LIST_POSITION)), UNSAVED_NAME);
  press_labelled_button(list_item_at(container_element, RENAMED_LIST_POSITION), 'cancel_action');
  expect(read_listed_names(container_element)).toEqual(SEEDED_CATEGORY_NAMES);
  expect((await read_category_list(database)).map((stored_record) => stored_record.name)).toEqual(SEEDED_CATEGORY_NAMES);
});

category_list_test('copies a category with its hidden media after the last category', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  await hide_media_in_category(database, await read_category_id_at(database, FIRST_LIST_POSITION), HIDDEN_MEDIA_ID);
  press_labelled_button(list_item_at(container_element, FIRST_LIST_POSITION), 'copy_category');
  const copied_name = [SEEDED_CATEGORY_NAMES[FIRST_LIST_POSITION], resolve_label('copy_category')].join(' ');
  await expect_listed_names(container_element, [...SEEDED_CATEGORY_NAMES, copied_name]);
  const stored_records = await read_category_list(database);
  const copied_record = stored_records[SEEDED_CATEGORY_NAMES.length];
  expect(copied_record?.category_id).toBe(CREATED_CATEGORY_ID);
  expect(copied_record?.hidden_media_ids).toEqual(stored_records[FIRST_LIST_POSITION]?.hidden_media_ids);
  expect(copied_record?.hidden_media_ids).toContain(HIDDEN_MEDIA_ID);
});

category_list_test('deletes a category after confirming', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  delete_listed_category(container_element, DELETED_LIST_POSITION);
  const kept_names = SEEDED_CATEGORY_NAMES.slice(FIRST_LIST_POSITION, DELETED_LIST_POSITION);
  await expect_listed_names(container_element, kept_names);
  expect((await read_category_list(database)).map((stored_record) => stored_record.name)).toEqual(kept_names);
});

category_list_test('cancelling a delete keeps the category', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  press_labelled_button(list_item_at(container_element, DELETED_LIST_POSITION), 'delete_category');
  press_labelled_button(list_item_at(container_element, DELETED_LIST_POSITION), 'cancel_action');
  expect(read_listed_names(container_element)).toEqual(SEEDED_CATEGORY_NAMES);
  expect(await read_category_list(database)).toHaveLength(SEEDED_CATEGORY_NAMES.length);
});

category_list_test('the last category cannot be deleted and the list says so', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  delete_listed_category(container_element, FIRST_LIST_POSITION);
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES.slice(ONE_DELETED_COUNT));
  delete_listed_category(container_element, FIRST_LIST_POSITION);
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES.slice(TWO_DELETED_COUNT));
  delete_listed_category(container_element, FIRST_LIST_POSITION);
  await expect_alert_text(container_element, resolve_label('last_category_cannot_be_deleted'));
  expect(read_listed_names(container_element)).toEqual(SEEDED_CATEGORY_NAMES.slice(TWO_DELETED_COUNT));
  expect(await read_category_list(database)).toHaveLength(ONE_DELETED_COUNT);
});

function names_with_first_two_swapped(): string[] {
  return [
    ...SEEDED_CATEGORY_NAMES.slice(SECOND_LIST_POSITION, THIRD_LIST_POSITION),
    ...SEEDED_CATEGORY_NAMES.slice(FIRST_LIST_POSITION, SECOND_LIST_POSITION),
    ...SEEDED_CATEGORY_NAMES.slice(THIRD_LIST_POSITION),
  ];
}

category_list_test('moves a category down and back, staying in reorder mode, and stores each order', async ({ container_element, database }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  press_reorder_then_move(container_element, FIRST_LIST_POSITION, 'move_category_down');
  const swapped_names = names_with_first_two_swapped();
  await expect_listed_names(container_element, swapped_names);
  expect(await read_stored_names(database)).toEqual(swapped_names);
  press_labelled_button(list_item_at(container_element, SECOND_LIST_POSITION), 'move_category_up');
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  expect(await read_stored_names(database)).toEqual(SEEDED_CATEGORY_NAMES);
});

category_list_test('the first category cannot move up and Done leaves reorder mode', async ({ container_element }) => {
  await expect_listed_names(container_element, SEEDED_CATEGORY_NAMES);
  const first_row = list_item_at(container_element, FIRST_LIST_POSITION);
  press_labelled_button(first_row, 'reorder_categories');
  expect(find_labelled_button(first_row, 'move_category_up').disabled).toBe(true);
  expect(find_labelled_button(first_row, 'move_category_down').disabled).toBe(false);
  press_labelled_button(first_row, 'finish_reordering');
  expect(find_labelled_button(first_row, 'rename_category').disabled).toBe(false);
});
