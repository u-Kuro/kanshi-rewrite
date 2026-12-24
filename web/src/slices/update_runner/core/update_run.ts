import { resolve_label, start_stage_progress } from '../../../kernel';
import type { label_key, stage_progress, stage_progress_options } from '../../../kernel';
import { UPDATE_RUN_RESULT_KINDS } from './update_run_constants';

export interface update_stage {
  readonly status_label: label_key;
  /** Stops its own work when the signal aborts and settles only after that, so no write outlives the run. */
  readonly run: (progress: stage_progress, cancel_signal: AbortSignal) => Promise<void>;
}

export interface update_run_options extends Omit<stage_progress_options, 'status_message'> {
  /** In the order they run. */
  readonly stages: readonly update_stage[];
  readonly cancel_signal: AbortSignal;
  /** Runs the work under the one update lock; resolves undefined without running it while another run holds the lock. */
  readonly run_exclusively: <work_result>(work: () => Promise<work_result>) => Promise<work_result | undefined>;
}

export type update_run_result =
  | { readonly result_kind: typeof UPDATE_RUN_RESULT_KINDS.completed }
  | { readonly result_kind: typeof UPDATE_RUN_RESULT_KINDS.cancelled; readonly stopped_label: label_key }
  | { readonly result_kind: typeof UPDATE_RUN_RESULT_KINDS.failed; readonly stopped_label: label_key; readonly failure_detail: string }
  | { readonly result_kind: typeof UPDATE_RUN_RESULT_KINDS.already_running };

/** A call rather than a property read, because the signal can change during any await. */
function was_cancelled(cancel_signal: AbortSignal): boolean {
  return cancel_signal.aborted;
}

/** One stage at a time: each one reads what the one before it saved. */
async function run_stages(options: update_run_options, stages: readonly update_stage[]): Promise<update_run_result> {
  const [next_stage, ...remaining_stages] = stages;
  if (next_stage === undefined) {
    return { result_kind: UPDATE_RUN_RESULT_KINDS.completed };
  }
  const { status_label: stopped_label } = next_stage;
  const cancelled_result = { result_kind: UPDATE_RUN_RESULT_KINDS.cancelled, stopped_label } as const;
  if (was_cancelled(options.cancel_signal)) {
    return cancelled_result;
  }
  try {
    const progress = start_stage_progress({ ...options, status_message: resolve_label(stopped_label) });
    await next_stage.run(progress, options.cancel_signal);
  } catch (failure) {
    return was_cancelled(options.cancel_signal)
      ? cancelled_result
      : { result_kind: UPDATE_RUN_RESULT_KINDS.failed, stopped_label, failure_detail: String(failure) };
  }
  return run_stages(options, remaining_stages);
}

/** One update run, manual or automatic. A second run is refused while one is active. */
export async function run_update(options: update_run_options): Promise<update_run_result> {
  const run_result = await options.run_exclusively(() => run_stages(options, options.stages));
  return run_result ?? { result_kind: UPDATE_RUN_RESULT_KINDS.already_running };
}
