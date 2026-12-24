import 'fake-indexeddb/auto';
import { createSignal, Show } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { request_result } from '../../../kernel';
import { mount_view, press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { add_category, create_categories_stores, hide_media_in_category, read_category_list, type category_record } from '../../categories';
import { CategoryHiddenToolbar } from '../../categories/ui';
import { create_default_media_filters } from '../core/media_filter_defaults';
import { create_hidden_media_view } from '../core/media_filter_hidden';
import { select_media_list_subjects } from '../core/media_filter_pipeline';
import { list_media_ids_of, make_subject, REFERENCE_CONTEXT } from '../core/media_filter_subject_test_support';

const MODES_DATABASE_NAME = 'media_list_hidden_modes';
const SHELF_ID = 'category_with_one_hidden';
const KEPT_MEDIA_ID = 11;
const HIDDEN_MEDIA_ID = 22;
const LISTED_SUBJECTS = [KEPT_MEDIA_ID, HIDDEN_MEDIA_ID].map((media_id) => make_subject({ media_id }));

async function open_shelf_with_one_hidden_entry(): Promise<IDBDatabase> {
  const open_request = indexedDB.open(MODES_DATABASE_NAME);
  open_request.addEventListener('upgradeneeded', () => {
    create_categories_stores(open_request.result);
  });
  const database = await request_result(open_request);
  await add_category({ database, category_id: SHELF_ID, name: SHELF_ID });
  await hide_media_in_category(database, SHELF_ID, HIDDEN_MEDIA_ID);
  return database;
}

function shown_media_text(shelf: category_record): string {
  const hidden_view = create_hidden_media_view(shelf.hidden_media_mode, shelf.hidden_media_ids);
  return list_media_ids_of(select_media_list_subjects(create_default_media_filters(), hidden_view, LISTED_SUBJECTS, REFERENCE_CONTEXT)).join();
}

/** The toolbar over the list it controls, as the shell will place them. */
function ShelfWithToolbar(props: { readonly database: IDBDatabase }) {
  const [shelf_record, set_shelf_record] = createSignal<category_record>();
  async function refresh_shelf(): Promise<void> {
    const [stored_shelf] = await read_category_list(props.database);
    set_shelf_record(stored_shelf);
  }
  void refresh_shelf();
  return (
    <Show when={shelf_record()}>
      {(present_shelf) => (
        <>
          <CategoryHiddenToolbar
            database={props.database}
            record={present_shelf()}
            find_title={String}
            on_change={() => {
              void refresh_shelf();
            }}
          />
          <output>{shown_media_text(present_shelf())}</output>
        </>
      )}
    </Show>
  );
}

it('changes the shown list with each hidden mode', async () => {
  const database = await open_shelf_with_one_hidden_entry();
  const { container_element, dispose } = mount_view(() => <ShelfWithToolbar database={database} />);
  async function expect_shown(expected_ids: readonly number[]): Promise<void> {
    await vi.waitFor(() => {
      expect(container_element.querySelector('output')?.textContent).toBe(expected_ids.join());
    });
  }
  await expect_shown([KEPT_MEDIA_ID]);
  press_labelled_button(container_element, 'hidden_filter_show_only_hidden');
  await expect_shown([HIDDEN_MEDIA_ID]);
  press_labelled_button(container_element, 'hidden_filter_show_all');
  await expect_shown([KEPT_MEDIA_ID, HIDDEN_MEDIA_ID]);
  press_labelled_button(container_element, 'hidden_filter_hide_hidden');
  await expect_shown([KEPT_MEDIA_ID]);
  dispose();
});
