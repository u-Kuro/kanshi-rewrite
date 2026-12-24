import * as valibot from 'valibot';
import { create_port_transport, create_rpc_caller } from '../../../kernel';
import type { message_endpoint, message_transport } from '../../../kernel';
import type { recommendation_build } from '../core/build_recommendations';
import { recommendation_build_cancelled_error } from '../core/recommendation_build_cancelled_error';
import type { build_recommendations_request, recommendation_progress } from '../core/recommendation_rpc_contract';
import { build_recommendations_method, recommendation_progress_schema } from '../core/recommendation_rpc_contract';
import { ERROR_EVENT_TYPE, RECOMMENDATION_WORKER_FAILED_MESSAGE } from './recommendation_worker_client_constants';

type worker_error_listener = (event: Event) => void;
type progress_listener = (progress: recommendation_progress) => void;

interface worker_error_endpoint {
  addEventListener(type: typeof ERROR_EVENT_TYPE, listener: worker_error_listener): void;
  removeEventListener(type: typeof ERROR_EVENT_TYPE, listener: worker_error_listener): void;
}

interface worker_termination {
  terminate(): void;
}

/** A dedicated worker as the client uses it: messages in and out, the error event, and a way to stop it for good. */
export type recommendation_worker = message_endpoint & worker_error_endpoint & worker_termination;

export type recommendation_worker_factory = () => recommendation_worker;

export interface recommendation_build_handle {
  readonly result: Promise<recommendation_build>;
  readonly cancel: () => void;
}

function forward_progress(transport: message_transport, on_progress: progress_listener): () => void {
  const report_progress_message = (incoming: unknown): void => {
    const progress = valibot.safeParse(recommendation_progress_schema, incoming);
    if (progress.success) {
      on_progress(progress.output);
    }
  };
  return transport.subscribe(report_progress_message);
}

function watch_worker_failure(worker: worker_error_endpoint, on_failure: worker_error_listener): () => void {
  worker.addEventListener(ERROR_EVENT_TYPE, on_failure);
  return (): void => {
    worker.removeEventListener(ERROR_EVENT_TYPE, on_failure);
  };
}

/**
 * Starts one build in a fresh worker. The result settles exactly once (finished, failed, cancelled or the worker errored); the rpc caller
 * never rejects pending calls when the worker dies, so the client settles by itself, then stops listening and terminates the worker.
 */
export function start_recommendation_build(
  create_worker: recommendation_worker_factory,
  request: build_recommendations_request,
  on_progress: progress_listener,
): recommendation_build_handle {
  const worker = create_worker();
  const transport = create_port_transport(worker);
  const caller = create_rpc_caller(transport);
  let cancel_build = (): void => undefined;
  const result = new Promise<recommendation_build>((resolve, reject) => {
    const stop_actions: (() => void)[] = [];
    let is_settled = false;
    const claim_settlement = (): boolean => {
      if (is_settled) {
        return false;
      }
      is_settled = true;
      for (const stop_action of stop_actions) {
        stop_action();
      }
      worker.terminate();
      return true;
    };
    const resolve_once = (build: recommendation_build): void => {
      if (claim_settlement()) {
        resolve(build);
      }
    };
    const reject_once = (failure: Error): void => {
      if (claim_settlement()) {
        reject(failure);
      }
    };
    const reject_with_reason = (reason: unknown): void => {
      reject_once(reason instanceof Error ? reason : new Error(RECOMMENDATION_WORKER_FAILED_MESSAGE));
    };
    stop_actions.push(forward_progress(transport, on_progress));
    stop_actions.push(
      watch_worker_failure(worker, (): void => {
        reject_once(new Error(RECOMMENDATION_WORKER_FAILED_MESSAGE));
      }),
    );
    cancel_build = (): void => {
      reject_once(new recommendation_build_cancelled_error());
    };
    caller.call(build_recommendations_method, request).then(resolve_once, reject_with_reason);
  });
  return {
    result,
    cancel: (): void => {
      cancel_build();
    },
  };
}
