import { createSignal, flush } from 'solid-js';
import { beforeAll, expect, test, vi } from 'vitest';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import type { user_list_entry_record } from '../../user_list';
import { SAVE_LIST_ENTRY_OUTCOME } from '../core/save_list_entry_constants';
import { ListEntryDrawer } from './list_entry_drawer';

const MEDIA_ID = 11;
const OPENED_ENTRY: user_list_entry_record = { media_id: MEDIA_ID, list_status: 'CURRENT', score: 6, progress: 3, progress_volumes: 0 };
const REFRESHED_PROGRESS = 5;
const TYPED_SCORE = 8;

beforeAll(install_dialog_stand_in);

test('a refresh behind the open drawer reaches the untouched fields and saving sends only what the user changed', async () => {
  const on_save = vi.fn(() => Promise.resolve({ outcome_kind: SAVE_LIST_ENTRY_OUTCOME.saved, entry_record: OPENED_ENTRY }));
  const [stored_entry, set_stored_entry] = createSignal(OPENED_ENTRY);
  const view = mount_view(() => <ListEntryDrawer media_id={MEDIA_ID} media_type="ANIME" stored_entry={stored_entry()} on_save={on_save} on_close={() => undefined} />);
  try {
    const find_input = (input_value: number) =>
      Array.from(view.container_element.querySelectorAll('input')).find((input_element) => input_element.value === String(input_value));
    const score_input = find_input(OPENED_ENTRY.score);
    if (score_input === undefined) {
      throw new Error('The drawer was expected to show the stored score');
    }
    score_input.value = String(TYPED_SCORE);
    score_input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    set_stored_entry({ ...OPENED_ENTRY, progress: REFRESHED_PROGRESS });
    flush();
    expect(find_input(REFRESHED_PROGRESS)).toBeDefined();
    expect(find_input(TYPED_SCORE)).toBeDefined();
    press_labelled_button(view.container_element, 'save_entry');
    await vi.waitFor(() => expect(on_save.mock.calls).toEqual([[{ media_id: MEDIA_ID, score: TYPED_SCORE }]]));
  } finally {
    view.dispose();
  }
});
