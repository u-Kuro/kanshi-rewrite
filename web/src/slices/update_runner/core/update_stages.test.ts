import { describe, expect, test, vi } from 'vitest';
import { create_progress_tracker, MEDIA_TYPE } from '../../../kernel';
import { MEDIA_PAGE_FETCH_KIND } from '../../catalog';
import { RECOMMENDATION_PROGRESS_KIND, RECOMMENDATION_PROGRESS_STAGES } from '../../recommendations';
import { USER_LIST_FAILURE_KIND, USER_LIST_FETCH_KIND } from '../../user_list';
import { PROGRESS_UNITS_PER_BUILD_STAGE } from './update_run_constants';
import { create_update_stages, SLICE_OPERATIONS } from './update_stages';
import type { slice_operations, update_stage_options } from './update_stages';

/* The other slices test their own cancelling; these tests check that each stage passes the cancel on to them. */
const CATALOG_STAGE = 0;
const LIST_STAGE = 1;
const RECOMMENDATION_STAGE = 2;
const HALF_FRACTION = 0.5;
const FAILURE_DETAIL = 'the list could not be read in the stage test';
const CANCELLED_BUILD_MESSAGE = 'the stage test build was cancelled';

type stage_index = typeof CATALOG_STAGE | typeof LIST_STAGE | typeof RECOMMENDATION_STAGE;
type cancel_case = readonly [string, stage_index, (controller: AbortController) => Partial<slice_operations>];

const receive_build = vi.fn<update_stage_options['receive_build']>();
const stage_options = {
  database: {} as IDBDatabase,
  pipeline: { send_request: vi.fn() },
  user_name: 'stage-test-user',
  access_token: null,
  entries_per_chunk: 1,
  log_error_messages: vi.fn(),
  create_worker: vi.fn(),
  read_build_request: vi.fn(),
  receive_build,
} satisfies update_stage_options;

const recorded_units: number[] = [];

function run_stage(index: stage_index, cancel_signal: AbortSignal, operations: Partial<slice_operations>): Promise<void> {
  const tracker = create_progress_tracker({ read_clock_milliseconds: Date.now });
  const progress = {
    tracker: {
      ...tracker,
      record_completed_units: (units: number): void => {
        recorded_units.push(units);
        tracker.record_completed_units(units);
      },
    },
    publish_progress: vi.fn(),
  };
  return create_update_stages(stage_options, { ...SLICE_OPERATIONS, ...operations })[index].run(progress, cancel_signal);
}

/** Stands for a slice that is cancelled while it works: it can only stop if it was given the signal. */
function stop_on_cancel(controller: AbortController) {
  return ({ signal }: { readonly signal?: AbortSignal | undefined }): Promise<never> => {
    controller.abort();
    signal?.throwIfAborted();
    return Promise.reject(new Error('the stage did not pass its cancel signal on'));
  };
}

const CANCEL_CASES: readonly cancel_case[] = [
  ['the catalog update', CATALOG_STAGE, (controller) => ({ update_catalog: stop_on_cancel(controller) })],
  [
    'the local catalog build',
    CATALOG_STAGE,
    (controller) => ({
      update_catalog: () => Promise.resolve({ fetch_kind: MEDIA_PAGE_FETCH_KIND.rebuild_needed }),
      build_catalog_locally: stop_on_cancel(controller),
    }),
  ],
  ['the list refresh', LIST_STAGE, (controller) => ({ refresh_user_list: (_unused, options) => stop_on_cancel(controller)(options) })],
];

describe('cancelling the update stages', () => {
  test.each(CANCEL_CASES)('%s receives the cancel', async (_unused, index, operations_of) => {
    const controller = new AbortController();
    const stage_run = run_stage(index, controller.signal, operations_of(controller));
    await expect(stage_run).rejects.toSatisfy((thrown: unknown) => thrown === controller.signal.reason);
    expect(controller.signal.aborted).toBe(true);
  });

  test('the recommendation stage cancels the running build and keeps nothing', async () => {
    const controller = new AbortController();
    const failure = new Error(CANCELLED_BUILD_MESSAGE);
    const cancel = vi.fn<() => void>();
    /** Like the real build: only its cancel ends it. */
    const start_recommendation_build: slice_operations['start_recommendation_build'] = () => {
      const result = new Promise<never>((_unused, reject) => {
        cancel.mockImplementation(() => {
          reject(failure);
        });
      });
      queueMicrotask(() => {
        controller.abort();
      });
      return { result, cancel };
    };
    await expect(run_stage(RECOMMENDATION_STAGE, controller.signal, { start_recommendation_build })).rejects.toBe(failure);
    expect(cancel).toHaveBeenCalledOnce();
    expect(receive_build).not.toHaveBeenCalled();
  });
});

const FAILED_LIST_READ = { failure_kind: USER_LIST_FAILURE_KIND.request_failed, failure_detail: FAILURE_DETAIL } as const;
const FAILED_LIST_POSITION = { failed_media_type: MEDIA_TYPE.anime, failed_chunk_number: 1, chunks_read_count: 0 } as const;

describe('what the stages report', () => {
  test('a failed list read stops the run with the reason', async () => {
    const refresh_user_list: slice_operations['refresh_user_list'] = () =>
      Promise.resolve({ ...FAILED_LIST_READ, ...FAILED_LIST_POSITION, fetch_kind: USER_LIST_FETCH_KIND.failed });
    await expect(run_stage(LIST_STAGE, new AbortController().signal, { refresh_user_list })).rejects.toThrow(FAILURE_DETAIL);
  });

  test('build progress is recorded as whole units that add up', async () => {
    recorded_units.length = 0;
    const start_recommendation_build: slice_operations['start_recommendation_build'] = (_, _unused, on_progress) => {
      for (const fraction of [HALF_FRACTION, 1]) {
        on_progress({ kind: RECOMMENDATION_PROGRESS_KIND, stage: RECOMMENDATION_PROGRESS_STAGES[0], fraction });
      }
      return { result: Promise.reject(new Error(CANCELLED_BUILD_MESSAGE)), cancel: vi.fn() };
    };
    await expect(run_stage(RECOMMENDATION_STAGE, new AbortController().signal, { start_recommendation_build })).rejects.toThrow();
    const half_stage_units = PROGRESS_UNITS_PER_BUILD_STAGE * HALF_FRACTION;
    expect(recorded_units).toEqual([half_stage_units, half_stage_units]);
  });
});
