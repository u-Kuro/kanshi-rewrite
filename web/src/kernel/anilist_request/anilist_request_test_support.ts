import * as valibot from 'valibot';
import type { anilist_transport, transport_request, transport_response } from './anilist_pipeline_contract';
import type { time_source } from './anilist_rate_limiter';
import { GRAPHQL_DATA_MEMBER } from './anilist_request_constants';

const SCRIPT_EXHAUSTED_MESSAGE = 'The scripted transport has no step left.';
const sent_body_schema = valibot.object({ query: valibot.string() });

export type fake_timeline = time_source;

/** Sleeping moves the clock forward, so a test never really waits. */
export function create_fake_timeline(start_milliseconds: number): fake_timeline {
  const timeline = { current_milliseconds: start_milliseconds };
  return {
    read_clock_milliseconds: () => timeline.current_milliseconds,
    sleep_milliseconds: async (duration_milliseconds) => {
      timeline.current_milliseconds += duration_milliseconds;
      await Promise.resolve();
    },
  };
}

/** A transport step is an answer to give back or an error to throw. */
export type scripted_step = transport_response | Error;

export interface scripted_transport {
  readonly transport: anilist_transport;
  readonly sent_requests: readonly transport_request[];
  readonly sent_at_milliseconds: readonly number[];
}

export function create_scripted_transport(steps: readonly scripted_step[], read_clock_milliseconds: () => number): scripted_transport {
  const sent_requests: transport_request[] = [];
  const sent_at_milliseconds: number[] = [];
  const transport: anilist_transport = (request) => {
    sent_requests.push(request);
    sent_at_milliseconds.push(read_clock_milliseconds());
    const scripted_step = steps[sent_requests.length - 1];
    if (scripted_step === undefined) {
      return Promise.reject(new Error(SCRIPT_EXHAUSTED_MESSAGE));
    }
    return scripted_step instanceof Error ? Promise.reject(scripted_step) : Promise.resolve(scripted_step);
  };
  return { transport, sent_requests, sent_at_milliseconds };
}

export function create_answer(status: number, body_text: string, header_values: Readonly<Record<string, string>> = {}): transport_response {
  return { status, body_text, headers: new Headers(header_values) };
}

export function repeat_answer(answer: transport_response, repeat_count: number): transport_response[] {
  return Array.from({ length: repeat_count }, () => answer);
}

export function create_data_body(answered_data: unknown, partial_error_messages: readonly string[] = []): string {
  const reported_errors = partial_error_messages.map((message) => ({ message }));
  return JSON.stringify({ [GRAPHQL_DATA_MEMBER]: answered_data, errors: reported_errors });
}

export function create_error_body(message: string): string {
  return JSON.stringify({ errors: [{ message }] });
}

export function read_sent_query_text(sent_request: transport_request): string {
  return valibot.parse(sent_body_schema, JSON.parse(sent_request.body_text)).query;
}

/** Time between each send and the one before it. */
export function measure_gaps_between_sends(sent_at_milliseconds: readonly number[]): number[] {
  return sent_at_milliseconds.slice(1).map((sent_at, index) => sent_at - (sent_at_milliseconds[index] ?? sent_at));
}
