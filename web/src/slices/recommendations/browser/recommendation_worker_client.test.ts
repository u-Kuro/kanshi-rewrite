import { describe, expect, test } from 'vitest';
import { GENERAL_STAGE_SCORES } from '../core/general_fallback_constants';
import { recommendation_build_cancelled_error } from '../core/recommendation_build_cancelled_error';
import type { recommendation_progress } from '../core/recommendation_rpc_contract';
import { one_listed_row_request, serve_on_channel } from './recommendation_build_test_support';
import { start_recommendation_build } from './recommendation_worker_client';
import type { recommendation_build_handle, recommendation_worker } from './recommendation_worker_client';
import { ERROR_EVENT_TYPE, RECOMMENDATION_WORKER_FAILED_MESSAGE } from './recommendation_worker_client_constants';

type progress_listener = (progress: recommendation_progress) => void;

interface worker_probe {
  readonly worker: recommendation_worker;
  readonly emit_worker_error: () => void;
  readonly terminated_total: () => number;
}

interface build_under_test {
  readonly probe: worker_probe;
  readonly handle: recommendation_build_handle;
}

const ignore_progress: progress_listener = (): void => undefined;

/** A worker made of one channel port (a port is an event target, so it carries the error event too); it counts how often it was terminated. */
function create_probe(port: MessagePort): worker_probe {
  port.start();
  let terminated_count = 0;
  const terminate = (): void => {
    terminated_count += 1;
    port.close();
  };
  return {
    worker: Object.assign(port, { terminate }),
    emit_worker_error: (): void => {
      port.dispatchEvent(new Event(ERROR_EVENT_TYPE));
    },
    terminated_total: (): number => terminated_count,
  };
}

/** A worker that is served by the real worker module. */
function serving_probe(): worker_probe {
  return create_probe(serve_on_channel().caller_port);
}

/** A worker nobody serves: it never answers and never reports progress. */
function silent_probe(): worker_probe {
  return create_probe(new MessageChannel().port1);
}

function start_build(probe: worker_probe, on_progress: progress_listener = ignore_progress): build_under_test {
  return { probe, handle: start_recommendation_build(() => probe.worker, one_listed_row_request(), on_progress) };
}

function expect_terminated_once(probe: worker_probe): void {
  expect(probe.terminated_total()).toBe(1);
}

describe('start_recommendation_build', () => {
  test('resolves with the finished build and terminates the worker', async () => {
    const serving = start_build(serving_probe());
    const build = await serving.handle.result;
    expect(build.records).toHaveLength(one_listed_row_request().pool.length);
    expect_terminated_once(serving.probe);
  });

  test('delivers the progress the worker reports', async () => {
    const reported_stages: string[] = [];
    const reporting = start_build(serving_probe(), (progress): void => {
      reported_stages.push(progress.stage);
    });
    await reporting.handle.result;
    expect(reported_stages).toContain(GENERAL_STAGE_SCORES);
  });

  test('cancel terminates the worker and rejects the result at once', async () => {
    const cancelled = start_build(silent_probe());
    cancelled.handle.cancel();
    await expect(cancelled.handle.result).rejects.toBeInstanceOf(recommendation_build_cancelled_error);
    expect_terminated_once(cancelled.probe);
  });

  test('rejects the result when the worker emits an error event', async () => {
    const failing = start_build(silent_probe());
    failing.probe.emit_worker_error();
    await expect(failing.handle.result).rejects.toThrow(RECOMMENDATION_WORKER_FAILED_MESSAGE);
    expect_terminated_once(failing.probe);
  });

  test('ignores a cancel and a worker error that come after the result settled', async () => {
    const finished = start_build(serving_probe());
    await finished.handle.result;
    finished.handle.cancel();
    finished.probe.emit_worker_error();
    await expect(finished.handle.result).resolves.toBeDefined();
    expect_terminated_once(finished.probe);
  });
});
