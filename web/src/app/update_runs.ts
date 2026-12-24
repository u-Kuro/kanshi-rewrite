import { createSignal } from 'solid-js';
import type { anilist_request_pipeline, key_value_storage, log_function } from '../kernel';
import { is_live_session, read_account_session } from '../slices/account';
import { replace_recommendations } from '../slices/recommendations';
import type { recommendation_build, recommendation_worker_factory } from '../slices/recommendations';
import { AUTO_UPDATE_ENTRY, read_setting } from '../slices/settings';
import { create_update_controller, create_update_stages, run_update, SLICE_OPERATIONS, UPDATE_RUN_RESULT_KINDS } from '../slices/update_runner';
import type { create_update_lock_runner, slice_operations, update_run_controls, update_run_result } from '../slices/update_runner';
import { MAXIMUM_ENTRIES_PER_CHUNK, read_user_list } from '../slices/user_list';
import { UPDATE_RUN_LOG_CODE } from './home_constants';
import { create_message_log } from './message_log';
import { read_build_request } from './recommendation_request';

export interface update_runs_inputs {
  readonly database: IDBDatabase;
  readonly pipeline: anilist_request_pipeline;
  readonly create_worker: recommendation_worker_factory;
  readonly history_storage: key_value_storage;
  readonly run_exclusively: ReturnType<typeof create_update_lock_runner>;
  readonly write_log: log_function;
  /** Wall-clock time, for the estimates and for when the last run completed. */
  readonly read_clock_milliseconds: () => number;
  readonly announce_data_change: () => void;
  /** A test stands in for the other slices here. */
  readonly operations?: slice_operations;
}

interface list_reader {
  readonly user_name: string | undefined;
  readonly access_token: string | null;
}

/** The signed-in person's list comes first, then the list stored last; without either there is no list to refresh. */
async function read_list_reader(database: IDBDatabase, now_milliseconds: number): Promise<list_reader> {
  const [session, stored_list] = await Promise.all([read_account_session(database), read_user_list(database)]);
  return {
    user_name: session?.user_name ?? stored_list.state?.username,
    access_token: is_live_session(session, now_milliseconds) ? session.access_token : null,
  };
}

async function store_build(database: IDBDatabase, build: recommendation_build): Promise<void> {
  await replace_recommendations(database, build.summary, build.records, build.rankings, build.title_items);
}

/** One update run: the catalog, then the list when there is one, then the recommendations. */
async function start_update_run(inputs: update_runs_inputs, controls: update_run_controls): Promise<update_run_result> {
  const { database, pipeline, create_worker, run_exclusively, read_clock_milliseconds, write_log } = inputs;
  const { user_name, access_token } = await read_list_reader(database, read_clock_milliseconds());
  const [catalog_stage, list_stage, recommendation_stage] = create_update_stages(
    {
      database,
      pipeline,
      create_worker,
      user_name: user_name ?? '',
      access_token,
      entries_per_chunk: MAXIMUM_ENTRIES_PER_CHUNK,
      log_error_messages: create_message_log(write_log, UPDATE_RUN_LOG_CODE),
      read_build_request: () => read_build_request(database),
      receive_build: (build) => store_build(database, build),
    },
    inputs.operations ?? SLICE_OPERATIONS,
  );
  const stages = user_name === undefined ? [catalog_stage, recommendation_stage] : [catalog_stage, list_stage, recommendation_stage];
  const run_result = await run_update({ ...controls, stages, run_exclusively, read_clock_milliseconds });
  if (run_result.result_kind === UPDATE_RUN_RESULT_KINDS.failed) {
    create_message_log(write_log, UPDATE_RUN_LOG_CODE)([run_result.stopped_label, run_result.failure_detail]);
  }
  // Every stage saves on its own, so a run that stopped part way may have changed data too.
  inputs.announce_data_change();
  return run_result;
}

/** The manual and automatic update runs of this page, with their state as a signal. */
export function create_update_runs(inputs: update_runs_inputs) {
  const controller = create_update_controller({
    start_update_run: (controls) => start_update_run(inputs, controls),
    read_auto_update: () => read_setting(inputs.database, AUTO_UPDATE_ENTRY),
    history_storage: inputs.history_storage,
    read_wall_clock_milliseconds: inputs.read_clock_milliseconds,
    publish_state: (next_state) => {
      set_state(next_state);
    },
  });
  const [state, set_state] = createSignal(controller.read_state());
  return { state, run_now: controller.run_manually, run_if_due: controller.run_automatically_if_due, cancel: controller.cancel_run };
}
