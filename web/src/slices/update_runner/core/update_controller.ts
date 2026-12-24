import type { key_value_storage } from '../../../kernel';
import { is_automatic_update_due } from './automatic_update';
import { read_last_completed_milliseconds, write_last_completed_milliseconds } from './update_history';
import { UPDATE_RUN_RESULT_KINDS } from './update_run_constants';
import type { update_run_result } from './update_run';

export interface update_controller_state {
  readonly is_running: boolean;
  /** The running step with its estimated time; undefined while idle. */
  readonly status_text: string | undefined;
  /** How the latest run of this session ended; undefined while one is running and before the first. */
  readonly last_result: update_run_result | undefined;
  readonly last_completed_milliseconds: number | undefined;
}

export interface update_run_controls {
  readonly cancel_signal: AbortSignal;
  readonly show_status_text: (status_text: string) => void;
}

export interface update_controller_options {
  /** One update run from start to end, which the signal stops. */
  readonly start_update_run: (controls: update_run_controls) => Promise<update_run_result>;
  /** The auto_update setting. */
  readonly read_auto_update: () => Promise<boolean>;
  readonly history_storage: key_value_storage;
  /** Wall-clock time, because it is compared across sessions. */
  readonly read_wall_clock_milliseconds: () => number;
  readonly publish_state: (state: update_controller_state) => void;
}

export interface update_controller {
  readonly read_state: () => update_controller_state;
  readonly run_manually: () => Promise<update_run_result>;
  /** Resolves undefined when no automatic run is due. */
  readonly run_automatically_if_due: () => Promise<update_run_result | undefined>;
  readonly cancel_run: () => void;
}

export function create_update_controller(options: update_controller_options): update_controller {
  const { history_storage, read_wall_clock_milliseconds } = options;
  let active_run: AbortController | undefined;
  let controller_state: update_controller_state = {
    is_running: false,
    status_text: undefined,
    last_result: undefined,
    last_completed_milliseconds: read_last_completed_milliseconds(history_storage),
  };

  function change_state(changes: Partial<update_controller_state>): void {
    controller_state = { ...controller_state, ...changes };
    options.publish_state(controller_state);
  }

  /** Saves the time of a completed run and returns what the finished run changes in the state. */
  function record_result(run_result: update_run_result): Partial<update_controller_state> {
    if (run_result.result_kind !== UPDATE_RUN_RESULT_KINDS.completed) {
      return { last_result: run_result };
    }
    const last_completed_milliseconds = read_wall_clock_milliseconds();
    write_last_completed_milliseconds(history_storage, last_completed_milliseconds);
    return { last_result: run_result, last_completed_milliseconds };
  }

  async function run_manually(): Promise<update_run_result> {
    if (active_run !== undefined) {
      return { result_kind: UPDATE_RUN_RESULT_KINDS.already_running };
    }
    const run_controller = new AbortController();
    active_run = run_controller;
    change_state({ is_running: true, last_result: undefined });
    let finished_changes: Partial<update_controller_state> = {};
    try {
      const run_result = await options.start_update_run({
        cancel_signal: run_controller.signal,
        show_status_text: (status_text) => {
          change_state({ status_text });
        },
      });
      finished_changes = record_result(run_result);
      return run_result;
    } finally {
      active_run = undefined;
      // One publish, so no reader sees an idle controller without the result of its run.
      change_state({ ...finished_changes, is_running: false, status_text: undefined });
    }
  }

  return {
    read_state: () => controller_state,
    run_manually,
    run_automatically_if_due: async () => {
      const auto_update = await options.read_auto_update();
      // The stored time also covers runs of other tabs; the state covers a storage that refuses writes.
      const last_completed_milliseconds =
        read_last_completed_milliseconds(history_storage) ?? controller_state.last_completed_milliseconds;
      const current_milliseconds = read_wall_clock_milliseconds();
      const is_due = is_automatic_update_due({ auto_update, last_completed_milliseconds, current_milliseconds });
      return is_due ? run_manually() : undefined;
    },
    cancel_run: () => {
      active_run?.abort();
    },
  };
}
