import { describe, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import { run_update } from './update_run';
import type { update_run_options, update_stage } from './update_run';
import { UPDATE_RUN_RESULT_KINDS } from './update_run_constants';

const STAGE_LABELS = ['downloading_catalog', 'building_catalog'] as const;
const [FIRST_LABEL, SECOND_LABEL] = STAGE_LABELS;
const HALF_DONE_MILLISECONDS = 6_059_000;
const TOTAL_UNITS = 2;
const FAILURE_TEXT = 'no answer';

interface run_record {
  readonly started_labels: string[];
  readonly status_texts: string[];
}

type stage_action = (label: string, controller: AbortController) => void;

const run_at_once: update_run_options['run_exclusively'] = (work) => work();
const refuse_lock: update_run_options['run_exclusively'] = () => Promise.resolve(undefined);
const finish_stage: stage_action = () => undefined;
const cancel_and_finish: stage_action = (label, controller) => {
  controller.abort(label);
};
const fail_stage: stage_action = () => {
  throw new Error(FAILURE_TEXT);
};

function cancel_and_reject(cancelled_label: string): stage_action {
  return (label, controller) => {
    if (label === cancelled_label) {
      controller.abort();
      controller.signal.throwIfAborted();
    }
  };
}

/** Runs both stages; act_in_stage is what a stage does once it has started. */
async function run_with(act_in_stage: stage_action, run_exclusively = run_at_once) {
  const record: run_record = { started_labels: [], status_texts: [] };
  const controller = new AbortController();
  let clock_milliseconds = 0;
  const stages: readonly update_stage[] = STAGE_LABELS.map((status_label) => ({
    status_label,
    run: async (progress) => {
      record.started_labels.push(status_label);
      progress.tracker.set_total_units(TOTAL_UNITS);
      clock_milliseconds += HALF_DONE_MILLISECONDS;
      progress.tracker.record_completed_units(1);
      progress.publish_progress();
      await Promise.resolve();
      act_in_stage(status_label, controller);
    },
  }));
  const result = await run_update({
    stages,
    run_exclusively,
    cancel_signal: controller.signal,
    read_clock_milliseconds: () => clock_milliseconds,
    show_status_text: (status_text) => record.status_texts.push(status_text),
  });
  return { result, ...record };
}

const cancelled_at = (stopped_label: string) => ({ result_kind: UPDATE_RUN_RESULT_KINDS.cancelled, stopped_label });

describe('update run', () => {
  test('shows the estimated time of each stage', async () => {
    const { status_texts } = await run_with(finish_stage);
    expect(status_texts).toContain(`${resolve_label(SECOND_LABEL)}: 100m 59s`);
  });

  test.each([
    {
      situation: 'every stage succeeds',
      act_in_stage: finish_stage,
      expected_result: { result_kind: UPDATE_RUN_RESULT_KINDS.completed },
      expected_started: [...STAGE_LABELS],
    },
    {
      situation: 'cancelled during the first stage',
      act_in_stage: cancel_and_reject(FIRST_LABEL),
      expected_result: cancelled_at(FIRST_LABEL),
      expected_started: [FIRST_LABEL],
    },
    {
      situation: 'cancelled during the last stage',
      act_in_stage: cancel_and_reject(SECOND_LABEL),
      expected_result: cancelled_at(SECOND_LABEL),
      expected_started: [...STAGE_LABELS],
    },
    {
      situation: 'a cancelled stage still finishes',
      act_in_stage: cancel_and_finish,
      expected_result: cancelled_at(SECOND_LABEL),
      expected_started: [FIRST_LABEL],
    },
    {
      situation: 'a stage fails',
      act_in_stage: fail_stage,
      expected_result: { result_kind: UPDATE_RUN_RESULT_KINDS.failed, stopped_label: FIRST_LABEL, failure_detail: `Error: ${FAILURE_TEXT}` },
      expected_started: [FIRST_LABEL],
    },
  ])('when $situation', async ({ act_in_stage, expected_result, expected_started }) => {
    const { result, started_labels } = await run_with(act_in_stage);
    expect(result).toEqual(expected_result);
    expect(started_labels).toEqual(expected_started);
  });

  test('runs nothing while another run holds the lock', async () => {
    await expect(run_with(finish_stage, refuse_lock)).resolves.toMatchObject({
      result: { result_kind: UPDATE_RUN_RESULT_KINDS.already_running },
      started_labels: [],
    });
  });
});
