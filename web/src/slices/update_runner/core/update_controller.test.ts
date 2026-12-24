import { expect, test } from 'vitest';
import {
  create_memory_key_value_storage,
  create_refusing_key_value_storage,
  rejection_of,
} from '../../../kernel/storage/storage_test_support';
import { create_update_controller } from './update_controller';
import type { update_controller_options, update_controller_state } from './update_controller';
import { read_last_completed_milliseconds, write_last_completed_milliseconds } from './update_history';
import type { update_run_result } from './update_run';
import {
  AUTOMATIC_UPDATE_MINIMUM_AGE_MILLISECONDS as MINIMUM_AGE,
  UPDATE_HISTORY_FORMAT_VERSION,
  UPDATE_HISTORY_STORAGE_KEY,
  UPDATE_RUN_RESULT_KINDS,
} from './update_run_constants';

const NOW = MINIMUM_AGE + MINIMUM_AGE;
const UNKNOWN_FORMAT_VERSION = UPDATE_HISTORY_FORMAT_VERSION + 1;
const REPEATED_CHECKS = 2;
const STATUS_TEXT = 'Updating list: 100m 59s';
const COMPLETED: update_run_result = { result_kind: UPDATE_RUN_RESULT_KINDS.completed };
const CANCELLED: update_run_result = { result_kind: UPDATE_RUN_RESULT_KINDS.cancelled, stopped_label: 'status_updating_list' };

const run_until_cancelled: update_controller_options['start_update_run'] = ({ cancel_signal }) =>
  new Promise((resolve) => {
    cancel_signal.addEventListener('abort', () => {
      resolve(CANCELLED);
    });
  });

function build_controller(changed_options: Partial<update_controller_options> = {}) {
  const published_states: update_controller_state[] = [];
  const history_storage = changed_options.history_storage ?? create_memory_key_value_storage();
  let started_runs = 0;
  const controller = create_update_controller({
    read_auto_update: () => Promise.resolve(true),
    read_wall_clock_milliseconds: () => NOW,
    publish_state: (state) => {
      published_states.push(state);
    },
    ...changed_options,
    history_storage,
    start_update_run: (controls) => {
      started_runs += 1;
      if (changed_options.start_update_run !== undefined) {
        return changed_options.start_update_run(controls);
      }
      controls.show_status_text(STATUS_TEXT);
      return Promise.resolve(COMPLETED);
    },
  });
  return { controller, published_states, history_storage, count_started_runs: () => started_runs };
}

type controller_fixture = ReturnType<typeof build_controller>;

function expect_manual_run({ controller }: controller_fixture, expected_result: update_run_result): Promise<void> {
  return expect(controller.run_manually()).resolves.toEqual(expected_result);
}

async function expect_runs_after_checks(fixture: controller_fixture, check_count: number, expected_runs: number): Promise<void> {
  for (let checked = 0; checked < check_count; checked += 1) {
    await fixture.controller.run_automatically_if_due();
  }
  expect(fixture.count_started_runs()).toBe(expected_runs);
}

function expect_running({ controller }: controller_fixture, is_running: boolean): void {
  expect(controller.read_state().is_running).toBe(is_running);
}

function expect_no_saved_run(history_storage: update_controller_options['history_storage']): void {
  expect(read_last_completed_milliseconds(history_storage)).toBeUndefined();
}

test('a manual run publishes its status text and saves when it completed', async () => {
  const fixture = build_controller();
  const { controller, published_states, history_storage } = fixture;
  await expect_manual_run(fixture, COMPLETED);
  expect(published_states.map((state) => [state.is_running, state.status_text])).toEqual([
    [true, undefined],
    [true, STATUS_TEXT],
    [false, undefined],
  ]);
  expect(controller.read_state()).toMatchObject({ last_result: COMPLETED, last_completed_milliseconds: NOW });
  expect(read_last_completed_milliseconds(history_storage)).toBe(NOW);
});

test.each([
  { situation: 'due because it never ran', auto_update: true, last_completed: undefined, expected_runs: 1 },
  { situation: 'due by age', auto_update: true, last_completed: NOW - MINIMUM_AGE, expected_runs: 1 },
  { situation: 'too recent', auto_update: true, last_completed: NOW - 1, expected_runs: 0 },
  { situation: 'switched off', auto_update: false, last_completed: undefined, expected_runs: 0 },
])('an automatic run that is $situation', async ({ auto_update, last_completed, expected_runs }) => {
  const history_storage = create_memory_key_value_storage();
  if (last_completed !== undefined) {
    write_last_completed_milliseconds(history_storage, last_completed);
  }
  const fixture = build_controller({ history_storage, read_auto_update: () => Promise.resolve(auto_update) });
  await expect_runs_after_checks(fixture, 1, expected_runs);
});

test('cancel stops the run, and a second run is refused while the first is active', async () => {
  const fixture = build_controller({ start_update_run: run_until_cancelled });
  const { controller, history_storage, count_started_runs } = fixture;
  const first_run = controller.run_manually();
  await expect_manual_run(fixture, { result_kind: UPDATE_RUN_RESULT_KINDS.already_running });
  expect_running(fixture, true);
  controller.cancel_run();
  await expect(first_run).resolves.toEqual(CANCELLED);
  expect(count_started_runs()).toBe(1);
  expect(controller.read_state()).toMatchObject({ is_running: false, last_result: CANCELLED });
  expect_no_saved_run(history_storage);
});

test('a run that rejects leaves the controller ready for the next one', async () => {
  const failure = new Error('lock unavailable');
  const fixture = build_controller({ start_update_run: () => Promise.reject(failure) });
  await expect(rejection_of(fixture.controller.run_manually())).resolves.toBe(failure);
  expect_running(fixture, false);
  await rejection_of(fixture.controller.run_manually());
  const attempted_runs = fixture.published_states.filter((state) => state.is_running);
  expect(attempted_runs).toHaveLength(fixture.count_started_runs());
});

test('a storage that refuses writes does not make every check run again', async () => {
  const fixture = build_controller({ history_storage: create_refusing_key_value_storage() });
  await expect_runs_after_checks(fixture, REPEATED_CHECKS, 1);
});

test('a history record of an unknown layout counts as never run', () => {
  const history_storage = create_memory_key_value_storage();
  history_storage.write_text(UPDATE_HISTORY_STORAGE_KEY, JSON.stringify({ format_version: UNKNOWN_FORMAT_VERSION, last_completed_milliseconds: NOW }));
  expect_no_saved_run(history_storage);
});
