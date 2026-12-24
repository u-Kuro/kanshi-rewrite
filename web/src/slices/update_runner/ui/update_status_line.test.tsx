import { createSignal, flush } from 'solid-js';
import { afterEach, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import { mount_view, press_labelled_button, query_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import type { mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { create_update_controller } from '../core/update_controller';
import type { update_controller_state } from '../core/update_controller';
import { UPDATE_RUN_RESULT_KINDS } from '../core/update_run_constants';
import { UpdateStatusLine } from './update_status_line';

const STATUS_TEXT = 'Updating Catalog: 100m 59s';
const IDLE_STATE: update_controller_state = {
  is_running: false,
  status_text: undefined,
  last_result: undefined,
  last_completed_milliseconds: undefined,
};

let mounted_line: mounted_view | undefined;

afterEach(() => {
  mounted_line?.dispose();
});

function read_line_text(): string | null | undefined {
  return mounted_line?.container_element.querySelector('[role="status"]')?.textContent;
}

function expect_only_button(shown_label: label_key, hidden_label: label_key): void {
  const line_element = mounted_line?.container_element ?? document.body;
  expect(query_labelled_button(line_element, shown_label)).toBeDefined();
  expect(query_labelled_button(line_element, hidden_label)).toBeUndefined();
}

function press(button_label: label_key): void {
  press_labelled_button(mounted_line?.container_element ?? document.body, button_label);
}

test('Update Now starts a run that shows its status text, and Cancel stops it', async () => {
  const [state, set_state] = createSignal(IDLE_STATE);
  const controller = create_update_controller({
    start_update_run: ({ cancel_signal, show_status_text }) =>
      new Promise((resolve) => {
        show_status_text(STATUS_TEXT);
        cancel_signal.addEventListener('abort', () => {
          resolve({ result_kind: UPDATE_RUN_RESULT_KINDS.cancelled, stopped_label: 'status_updating_catalog' });
        });
      }),
    read_auto_update: () => Promise.resolve(false),
    history_storage: create_memory_key_value_storage(),
    read_wall_clock_milliseconds: Date.now,
    publish_state: set_state,
  });
  let manual_run: Promise<unknown> | undefined;
  mounted_line = mount_view(() => (
    <UpdateStatusLine
      state={state()}
      on_update_now={() => {
        manual_run = controller.run_manually();
      }}
      on_cancel={controller.cancel_run}
    />
  ));
  expect_only_button('update_now', 'cancel_action');
  press('update_now');
  expect(read_line_text()).toBe(STATUS_TEXT);
  expect_only_button('cancel_action', 'update_now');
  press('cancel_action');
  await manual_run;
  flush();
  expect(read_line_text()).toBe('');
  expect_only_button('update_now', 'cancel_action');
});

test.each([
  { result_kind: UPDATE_RUN_RESULT_KINDS.failed, shown_label: 'update_failed' },
  { result_kind: UPDATE_RUN_RESULT_KINDS.already_running, shown_label: 'update_already_running' },
] as const)('an idle line after $result_kind says so', ({ result_kind, shown_label }) => {
  const last_result =
    result_kind === UPDATE_RUN_RESULT_KINDS.failed
      ? { result_kind, stopped_label: 'status_updating_list' as const, failure_detail: 'no answer' }
      : { result_kind };
  mounted_line = mount_view(() => (
    <UpdateStatusLine state={{ ...IDLE_STATE, last_result }} on_update_now={() => undefined} on_cancel={() => undefined} />
  ));
  expect(read_line_text()).toBe(resolve_label(shown_label));
});
