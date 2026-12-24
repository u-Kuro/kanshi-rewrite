import { describe, expect, test, vi } from 'vitest';
import { QUERY_VARIANT_LABEL_CURRENT } from './anilist_pipeline_constants';
import { create_anilist_request_pipeline } from './anilist_request_pipeline';
import type { anilist_request_pipeline_options } from './anilist_request_pipeline';

type stalled_wait = () => Promise<never>;

const never_settles: stalled_wait = () => new Promise<never>(() => undefined);
const failing_transport = (): Promise<never> => Promise.reject(new Error('The network failed in the abort test.'));
const ignore_response = (): undefined => undefined;

type staller = (stalled: stalled_wait) => Partial<anilist_request_pipeline_options>;

const stall_the_turn: staller = (stalled) => ({ limiter: { wait_for_turn: stalled, note_response: ignore_response } });
const stall_the_answer: staller = (stalled) => ({ transport: stalled });
const stall_the_backoff: staller = (stalled) => ({ sleep_milliseconds: stalled });

const expect_cancelled = (outcome: Promise<unknown>, { signal }: AbortController): Promise<void> =>
  expect(outcome).rejects.toBe(signal.reason);

function start_request(overrides: Partial<anilist_request_pipeline_options>, controller = new AbortController()) {
  const pipeline = create_anilist_request_pipeline({
    limiter: { wait_for_turn: () => Promise.resolve(), note_response: ignore_response },
    transport: failing_transport,
    sleep_milliseconds: () => Promise.resolve(),
    ...overrides,
  });
  const outcome = pipeline.send_request({
    request_kind: 'abort_test',
    variant_ladder: [{ variant_label: QUERY_VARIANT_LABEL_CURRENT, query_text: 'query Abort { Page { media { id } } }', degrades_run: false }],
    query_variables: {},
    access_token: null,
    manifest_endpoint_url: null,
    signal: controller.signal,
  });
  return { controller, outcome };
}

describe('cancelling a pipeline request', () => {
  test.each([
    { waiting_for: 'a turn', sends_before: 0, stall: stall_the_turn },
    { waiting_for: 'the answer', sends_before: 0, stall: stall_the_answer },
    { waiting_for: 'a retry backoff', sends_before: 1, stall: stall_the_backoff },
  ])('stops waiting for $waiting_for and sends nothing more', async ({ sends_before, stall }) => {
    const stalled = vi.fn(never_settles);
    const transport = vi.fn(failing_transport);
    const { controller, outcome } = start_request({ transport, ...stall(stalled) });
    await vi.waitFor(() => {
      expect(stalled).toHaveBeenCalledOnce();
    });
    controller.abort();
    await expect_cancelled(outcome, controller);
    expect(transport).toHaveBeenCalledTimes(sends_before);
  });

  test('sends nothing when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const transport = vi.fn(failing_transport);
    await expect_cancelled(start_request({ transport }, controller).outcome, controller);
    expect(transport).not.toHaveBeenCalled();
  });
});
