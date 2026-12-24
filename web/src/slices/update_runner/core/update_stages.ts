import { ABORT_EVENT_NAME } from '../../../kernel';
import type { stage_progress } from '../../../kernel';
import { build_catalog_locally, MEDIA_PAGE_FETCH_KIND, update_catalog } from '../../catalog';
import { RECOMMENDATION_PROGRESS_STAGES, start_recommendation_build } from '../../recommendations';
import type { build_recommendations_request, recommendation_build, recommendation_worker_factory } from '../../recommendations';
import { refresh_user_list, require_completed_user_list_fetch } from '../../user_list';
import type { user_list_fetch_options } from '../../user_list';
import type { update_stage } from './update_run';
import { PROGRESS_UNITS_PER_BUILD_STAGE } from './update_run_constants';

export interface update_stage_options extends Omit<user_list_fetch_options, 'signal'> {
  readonly database: IDBDatabase;
  readonly create_worker: recommendation_worker_factory;
  /** Read after the list refresh, so the build sees what the earlier stages saved. */
  readonly read_build_request: () => Promise<build_recommendations_request>;
  readonly receive_build: (build: recommendation_build) => Promise<void>;
}

/** What the stages call in the other slices; a parameter so tests can stand in for them. */
export const SLICE_OPERATIONS = { update_catalog, build_catalog_locally, refresh_user_list, start_recommendation_build };
export type slice_operations = typeof SLICE_OPERATIONS;

interface build_run {
  readonly options: update_stage_options;
  readonly operations: slice_operations;
  readonly progress: stage_progress;
  readonly cancel_signal: AbortSignal;
}

async function update_recommendations({ options, operations, progress, cancel_signal }: build_run): Promise<void> {
  const request = await options.read_build_request();
  cancel_signal.throwIfAborted();
  const { tracker, publish_progress } = progress;
  tracker.set_total_units(RECOMMENDATION_PROGRESS_STAGES.length * PROGRESS_UNITS_PER_BUILD_STAGE);
  let recorded_units = 0;
  const build_handle = operations.start_recommendation_build(options.create_worker, request, ({ stage, fraction }) => {
    const finished_stages = RECOMMENDATION_PROGRESS_STAGES.indexOf(stage) + fraction;
    const reached_units = Math.round(finished_stages * PROGRESS_UNITS_PER_BUILD_STAGE);
    if (reached_units > recorded_units) {
      tracker.record_completed_units(reached_units - recorded_units);
      recorded_units = reached_units;
      publish_progress();
    }
  });
  cancel_signal.addEventListener(ABORT_EVENT_NAME, build_handle.cancel, { once: true });
  try {
    const build = await build_handle.result;
    cancel_signal.throwIfAborted();
    await options.receive_build(build);
  } finally {
    cancel_signal.removeEventListener(ABORT_EVENT_NAME, build_handle.cancel);
  }
}

export function create_update_stages(
  options: update_stage_options,
  operations: slice_operations = SLICE_OPERATIONS,
): readonly [update_stage, update_stage, update_stage] {
  const { database, pipeline, log_error_messages } = options;
  return [
    {
      status_label: 'status_updating_catalog',
      /** An incremental update, or the full local build when there is no catalog to update. */
      run: async (progress, cancel_signal) => {
        const request = { database, pipeline, log_error_messages, signal: cancel_signal };
        const update_result = await operations.update_catalog(request);
        if (update_result.fetch_kind === MEDIA_PAGE_FETCH_KIND.rebuild_needed) {
          await operations.build_catalog_locally({ ...request, progress });
        }
      },
    },
    {
      status_label: 'status_updating_list',
      /** The refresh hands a failed read back instead of rejecting, so the run has to be stopped here. */
      run: async (_unused, cancel_signal) => {
        require_completed_user_list_fetch(await operations.refresh_user_list(database, { ...options, signal: cancel_signal }));
      },
    },
    {
      status_label: 'status_updating_recommendations',
      run: (progress, cancel_signal) => update_recommendations({ options, operations, progress, cancel_signal }),
    },
  ];
}
