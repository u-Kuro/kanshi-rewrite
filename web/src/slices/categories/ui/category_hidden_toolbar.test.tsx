import 'fake-indexeddb/auto';
import { createSignal, Show } from 'solid-js';
import * as valibot from 'valibot';
import { expect, it, vi } from 'vitest';
import { DEFAULT_HIDDEN_MEDIA_MODE, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, type label_key } from '../../../kernel';
import { find_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { hide_media_in_category, read_category_list } from '../browser/categories_store';
import { CATEGORY_IDS, expect_hidden_media_ids, FIRST_MEDIA_ID, SECOND_MEDIA_ID } from '../browser/categories_store_test_support';
import { category_record_schema, type category_record } from '../core/category_record';
import { CategoryHiddenToolbar } from './category_hidden_toolbar';
import { category_view_test, press_labelled_button } from './category_list_test_support';

async function read_toolbar_category(database: IDBDatabase): Promise<category_record | undefined> {
  const stored_records = await read_category_list(database);
  return stored_records.find((stored_record) => stored_record.category_id === CATEGORY_IDS.first);
}

/** Owns the record as the app would: two entries are hidden first, and every change reads the category again. */
function ToolbarOwner(props: { readonly database: IDBDatabase }) {
  const [owned_record, set_owned_record] = createSignal<category_record>();
  async function refresh_owned_record(): Promise<void> {
    set_owned_record(await read_toolbar_category(props.database));
  }
  async function hide_both_entries(): Promise<void> {
    await hide_media_in_category(props.database, CATEGORY_IDS.first, FIRST_MEDIA_ID);
    await hide_media_in_category(props.database, CATEGORY_IDS.first, SECOND_MEDIA_ID);
    await refresh_owned_record();
  }
  void hide_both_entries();
  return (
    <Show when={owned_record()}>
      {(present_record) => (
        <CategoryHiddenToolbar
          database={props.database}
          record={present_record()}
          find_title={(media_id) => `entry ${String(media_id)}`}
          on_change={() => {
            void refresh_owned_record();
          }}
        />
      )}
    </Show>
  );
}

function render_toolbar(database: IDBDatabase) {
  return <ToolbarOwner database={database} />;
}

async function expect_pressed(parent_element: ParentNode, button_label: label_key): Promise<void> {
  await vi.waitFor(() => {
    expect(find_labelled_button(parent_element, button_label).getAttribute('aria-pressed')).toBe('true');
  });
}

async function expect_toolbar_hidden_ids(database: IDBDatabase, expected_ids: readonly number[]): Promise<void> {
  await vi.waitFor(async () => {
    await expect_hidden_media_ids(database, CATEGORY_IDS.first, expected_ids);
  });
}

category_view_test('keeps the chosen hidden mode on the category', render_toolbar, async ({ database, container_element }) => {
  await vi.waitFor(() => {
    find_labelled_button(container_element, 'hidden_filter_hide_hidden');
  });
  await expect_pressed(container_element, 'hidden_filter_hide_hidden');
  await press_labelled_button(container_element, 'hidden_filter_show_only_hidden');
  await expect_pressed(container_element, 'hidden_filter_show_only_hidden');
  expect((await read_toolbar_category(database))?.hidden_media_mode).toBe(HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN);
});

category_view_test('unhides all of one category after Confirm and puts them back on Undo', render_toolbar, async ({ database, container_element }) => {
  await vi.waitFor(() => {
    find_labelled_button(container_element, 'unhide_all_in_category');
  });
  await press_labelled_button(container_element, 'unhide_all_in_category');
  await expect_toolbar_hidden_ids(database, [FIRST_MEDIA_ID, SECOND_MEDIA_ID]);
  await press_labelled_button(container_element, 'confirm_action');
  await expect_toolbar_hidden_ids(database, []);
  await press_labelled_button(container_element, 'undo_action');
  await expect_toolbar_hidden_ids(database, [FIRST_MEDIA_ID, SECOND_MEDIA_ID]);
});

category_view_test('shows one entry again from the Hidden List', render_toolbar, async ({ database, container_element }) => {
  await vi.waitFor(() => {
    find_labelled_button(container_element, 'hidden_list_view');
  });
  await press_labelled_button(container_element, 'hidden_list_view');
  const first_row = await vi.waitFor(() => {
    const listed_rows = container_element.querySelectorAll('li');
    expect(listed_rows).toHaveLength([FIRST_MEDIA_ID, SECOND_MEDIA_ID].length);
    return listed_rows[0] as HTMLLIElement;
  });
  await press_labelled_button(first_row, 'show_entry');
  await expect_toolbar_hidden_ids(database, [SECOND_MEDIA_ID]);
});

it('reads a category written before the mode existed with the default mode', () => {
  const older_record = { category_id: CATEGORY_IDS.first, name: CATEGORY_IDS.first, position: 0, hidden_media_ids: [] };
  expect(valibot.parse(category_record_schema, older_record).hidden_media_mode).toBe(DEFAULT_HIDDEN_MEDIA_MODE);
});
