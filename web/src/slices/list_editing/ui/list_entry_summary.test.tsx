import { flush } from 'solid-js';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { MEDIA_TYPE, resolve_label } from '../../../kernel';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { find_labelled_button, mount_view, press_labelled_button, type mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import type { save_list_entry_result } from '../core/save_list_entry';
import { SAVE_LIST_ENTRY_OUTCOME } from '../core/save_list_entry_constants';
import { ListEntrySummary } from './list_entry_summary';

const EDITED_MEDIA_ID = 21;
const DRAWER_HEIGHT = 300;
const STORED_ENTRY: user_list_entry_record = {
  media_id: EDITED_MEDIA_ID,
  list_status: USER_LIST_STATUSES.current,
  score: 8,
  progress: 3,
  progress_volumes: 0,
};
const SAVED_RESULT: save_list_entry_result = { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.saved, entry_record: STORED_ENTRY };
const mounted_views: mounted_view[] = [];

function mount_summary(save_result: save_list_entry_result = SAVED_RESULT) {
  const on_save = vi.fn(() => Promise.resolve(save_result));
  const view = mount_view(() => <ListEntrySummary media_id={EDITED_MEDIA_ID} media_type={MEDIA_TYPE.anime} stored_entry={STORED_ENTRY} on_save={on_save} />);
  mounted_views.push(view);
  return { on_save, container_element: view.container_element };
}

const open_dialog_of = (container_element: HTMLElement) => container_element.querySelector('dialog');

function open_drawer(container_element: HTMLElement): HTMLDialogElement {
  press_labelled_button(container_element, 'edit_entry');
  const dialog_element = open_dialog_of(container_element);
  if (dialog_element === null) {
    throw new Error('The drawer did not open');
  }
  return dialog_element;
}

function drag_handle(dialog_element: HTMLDialogElement, dragged_distance: number): void {
  Object.defineProperty(dialog_element, 'offsetHeight', { value: DRAWER_HEIGHT });
  const handle_element = dialog_element.querySelector('div');
  handle_element?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 0 }));
  handle_element?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientY: dragged_distance }));
  flush();
}

function type_progress(dialog_element: HTMLDialogElement, typed_text: string): void {
  const progress_input = dialog_element.querySelectorAll('input')[1];
  if (progress_input === undefined) {
    throw new Error('Missing progress field');
  }
  progress_input.value = typed_text;
  progress_input.dispatchEvent(new Event('input', { bubbles: true }));
  flush();
}

beforeAll(() => {
  install_dialog_stand_in();
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  for (const view of mounted_views.splice(0)) {
    view.dispose();
  }
});

describe('ListEntrySummary', () => {
  test('opens the drawer from each shown text and from the edit button', () => {
    const { container_element } = mount_summary();
    const opening_buttons = Array.from(container_element.querySelectorAll('button'));
    expect(opening_buttons.map((opening_button) => opening_button.textContent)).toEqual(['Status: Watching', 'Score: 8', 'Episodes: 3', resolve_label('edit_entry')]);
    for (const opening_button of opening_buttons) {
      opening_button.click();
      flush();
      expect(open_dialog_of(container_element)?.open).toBe(true);
      press_labelled_button(container_element, 'close_action');
      expect(open_dialog_of(container_element)).toBeNull();
    }
  });

  test('closes on a drag past a third of the drawer and stays on a shorter one', () => {
    const { container_element } = mount_summary();
    const dialog_element = open_drawer(container_element);
    drag_handle(dialog_element, DRAWER_HEIGHT / 4);
    expect(open_dialog_of(container_element)).not.toBeNull();
    drag_handle(dialog_element, DRAWER_HEIGHT / 2);
    expect(open_dialog_of(container_element)).toBeNull();
  });

  test('saves only the changed fields and closes', async () => {
    const { container_element, on_save } = mount_summary();
    const dialog_element = open_drawer(container_element);
    expect(find_labelled_button(dialog_element, 'save_entry').disabled).toBe(true);
    type_progress(dialog_element, '4');
    press_labelled_button(dialog_element, 'save_entry');
    expect(on_save).toHaveBeenCalledWith({ media_id: EDITED_MEDIA_ID, progress: 4 });
    await vi.waitFor(() => expect(open_dialog_of(container_element)).toBeNull());
  });

  test('stays open and says why when the save fails', async () => {
    const { container_element } = mount_summary({ outcome_kind: SAVE_LIST_ENTRY_OUTCOME.sign_in_required });
    const dialog_element = open_drawer(container_element);
    press_labelled_button(dialog_element, 'list_status_completed');
    press_labelled_button(dialog_element, 'save_entry');
    await vi.waitFor(() => expect(dialog_element.textContent).toContain(resolve_label('save_needs_sign_in')));
    expect(find_labelled_button(dialog_element, 'save_entry').disabled).toBe(false);
  });
});
