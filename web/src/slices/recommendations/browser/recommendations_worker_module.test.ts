import { create_port_transport, create_rpc_caller } from '../../../kernel';
import * as valibot from 'valibot';
import { GENERAL_STAGE_SCORES } from '../core/general_fallback_constants';
import type { build_recommendations_request } from '../core/recommendation_rpc_contract';
import { recommendation_progress_schema, recommendation_build_schema, build_recommendations_method } from '../core/recommendation_rpc_contract';
import { describe, expect, test } from 'vitest';
import { one_listed_row_request, serve_on_channel } from './recommendation_build_test_support';

interface serving_harness {
  readonly call_build: (request: build_recommendations_request) => Promise<unknown>;
  readonly caller_side_messages: readonly unknown[];
  readonly loaded_api_count: () => number;
}

/** Serves the worker module on one port of a channel and calls it from the other port, as a page calls its worker. */
function start_serving(): serving_harness {
  const { caller_port, loaded_api_count } = serve_on_channel();
  const caller_side_messages: unknown[] = [];
  const caller_transport = create_port_transport(caller_port);
  caller_transport.subscribe((message: unknown): void => {
    caller_side_messages.push(message);
  });
  const caller = create_rpc_caller(caller_transport);
  return {
    call_build: (request) => caller.call(build_recommendations_method, request),
    caller_side_messages,
    loaded_api_count,
  };
}

describe('serve_recommendation_worker', () => {
  test('answers a build request over the endpoint with general recommendations when one row is listed', async () => {
    const harness = start_serving();
    const request = one_listed_row_request();
    const build = valibot.parse(recommendation_build_schema, await harness.call_build(request));
    expect(request.pool).toHaveLength(build.records.length);
    expect(harness.loaded_api_count()).toBe(0);
  });

  test('posts the build progress back on the same endpoint', async () => {
    const harness = start_serving();
    await harness.call_build(one_listed_row_request());
    const reported_stages = harness.caller_side_messages.flatMap((message) => {
      const parsed = valibot.safeParse(recommendation_progress_schema, message);
      return parsed.success ? [parsed.output.stage] : [];
    });
    expect(reported_stages).toContain(GENERAL_STAGE_SCORES);
  });
});
