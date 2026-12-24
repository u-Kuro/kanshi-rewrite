import { wait_unless_aborted } from './abortable_wait';
import { resolve_endpoint_url } from './anilist_endpoint_policy';
import { calculate_outage_backoff_milliseconds } from './anilist_outage_backoff';
import {
  FIRST_VARIANT_INDEX,
  MAXIMUM_OUTAGE_RETRIES,
  MAXIMUM_RATE_LIMITED_RETRIES,
  NO_BACKOFF_MILLISECONDS,
  OUTCOME_ALL_VARIANTS_REJECTED,
  OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
  OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED,
  TRANSPORT_FAILURE_MESSAGE,
} from './anilist_pipeline_constants';
import type {
  transport_response,
  transport_request,
  query_variant_ladder,
  query_variant,
  pipeline_request,
  pipeline_outcome,
  failed_outcome_kind,
  failed_outcome,
  answered_outcome,
  anilist_transport,
} from './anilist_pipeline_contract';
import type { anilist_rate_limiter, time_source } from './anilist_rate_limiter';
import {
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_OUTAGE,
  RESPONSE_CLASS_RATE_LIMITED,
  RESPONSE_CLASS_UNEXPECTED,
  RESPONSE_CLASS_VARIANT_REJECTED,
} from './anilist_request_constants';
import type { classified_response } from './anilist_response_classifier';
import { classify_anilist_response } from './anilist_response_classifier';
import type { response_class } from './anilist_request_constants';

export interface anilist_request_pipeline_options {
  /** One limiter shared by every pipeline on the device (U21). */
  readonly limiter: anilist_rate_limiter;
  readonly transport: anilist_transport;
  /** Used for the outage backoff only; the limiter sleeps by itself. */
  readonly sleep_milliseconds: time_source['sleep_milliseconds'];
}

export interface anilist_request_pipeline {
  /** Sends one request through the limiter, the variant ladder and the retry rules. It does not throw for an AniList or network failure. */
  readonly send_request: (request: pipeline_request) => Promise<pipeline_outcome>;
}

/** Counters of one request; the step deciders change them. */
interface attempt_state {
  variant_index: number;
  outage_retry_count: number;
  rate_limited_retry_count: number;
  attempt_count: number;
}

interface retry_decision {
  readonly backoff_milliseconds: number;
}

type step_decision = pipeline_outcome | retry_decision;

interface step_context {
  readonly classified: classified_response;
  readonly state: attempt_state;
  readonly variant_ladder: query_variant_ladder;
}

/** Everything one request needs while it runs: passed as one object so the helpers share one parameter. */
interface attempt_context {
  readonly options: anilist_request_pipeline_options;
  readonly request: pipeline_request;
  readonly state: attempt_state;
}

const RETRY_AT_ONCE: retry_decision = { backoff_milliseconds: NO_BACKOFF_MILLISECONDS };

function is_retry_decision(decision: step_decision): decision is retry_decision {
  return 'backoff_milliseconds' in decision;
}

function pick_variant(variant_ladder: query_variant_ladder, variant_index: number): query_variant {
  return variant_ladder[variant_index] ?? variant_ladder[FIRST_VARIANT_INDEX];
}

function finish_with(outcome_kind: failed_outcome_kind, step_context: step_context): failed_outcome {
  return { outcome_kind, error_messages: step_context.classified.error_messages, attempt_count: step_context.state.attempt_count };
}

function decide_answered(step_context: step_context): answered_outcome {
  const used_variant = pick_variant(step_context.variant_ladder, step_context.state.variant_index);
  return {
    outcome_kind: RESPONSE_CLASS_DATA,
    answered_data: step_context.classified.answered_data,
    error_messages: step_context.classified.error_messages,
    variant_label: used_variant.variant_label,
    degraded: used_variant.degrades_run,
    attempt_count: step_context.state.attempt_count,
  };
}

/** Only a refused query text moves on to the next variant (architecture.md 17.2). */
function decide_variant_rejected(step_context: step_context): step_decision {
  const next_variant_index = step_context.state.variant_index + 1;
  if (next_variant_index >= step_context.variant_ladder.length) {
    return finish_with(OUTCOME_ALL_VARIANTS_REJECTED, step_context);
  }
  step_context.state.variant_index = next_variant_index;
  return RETRY_AT_ONCE;
}

/** The wait itself happens in the limiter, which has already read the answer headers. */
function decide_rate_limited(step_context: step_context): step_decision {
  step_context.state.rate_limited_retry_count += 1;
  return step_context.state.rate_limited_retry_count > MAXIMUM_RATE_LIMITED_RETRIES
    ? finish_with(OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED, step_context)
    : RETRY_AT_ONCE;
}

function decide_outage(step_context: step_context): step_decision {
  step_context.state.outage_retry_count += 1;
  return step_context.state.outage_retry_count > MAXIMUM_OUTAGE_RETRIES
    ? finish_with(OUTCOME_OUTAGE_RETRIES_EXHAUSTED, step_context)
    : { backoff_milliseconds: calculate_outage_backoff_milliseconds(step_context.state.outage_retry_count) };
}

function decide_authentication_failed(step_context: step_context): failed_outcome {
  return finish_with(RESPONSE_CLASS_AUTHENTICATION_FAILED, step_context);
}

function decide_ip_blocked(step_context: step_context): failed_outcome {
  return finish_with(RESPONSE_CLASS_IP_BLOCKED, step_context);
}

function decide_unexpected(step_context: step_context): failed_outcome {
  return finish_with(RESPONSE_CLASS_UNEXPECTED, step_context);
}

/** One decider per response class: the Record type makes a missing class a compile error. */
const STEP_DECIDERS: Record<response_class, (stepContext: step_context) => step_decision> = {
  [RESPONSE_CLASS_DATA]: decide_answered,
  [RESPONSE_CLASS_VARIANT_REJECTED]: decide_variant_rejected,
  [RESPONSE_CLASS_RATE_LIMITED]: decide_rate_limited,
  [RESPONSE_CLASS_AUTHENTICATION_FAILED]: decide_authentication_failed,
  [RESPONSE_CLASS_OUTAGE]: decide_outage,
  [RESPONSE_CLASS_IP_BLOCKED]: decide_ip_blocked,
  [RESPONSE_CLASS_UNEXPECTED]: decide_unexpected,
};

function build_transport_request(request: pipeline_request, variant: query_variant): transport_request {
  return {
    url: resolve_endpoint_url({
      manifest_endpoint_url: request.manifest_endpoint_url,
      carries_access_token: request.access_token !== null,
    }),
    body_text: JSON.stringify({ query: variant.query_text, variables: request.query_variables }),
    access_token: request.access_token,
    signal: request.signal,
  };
}

/** A transport that threw got no answer at all: an outage, never a reason to leave a query text. */
function classify_transport_failure(failure: unknown): classified_response {
  const failure_message = failure instanceof Error ? failure.message : TRANSPORT_FAILURE_MESSAGE;
  return { response_class: RESPONSE_CLASS_OUTAGE, answered_data: null, error_messages: [failure_message] };
}

async function send_attempt(attempt_context: attempt_context): Promise<classified_response> {
  const { limiter, transport } = attempt_context.options;
  const { signal } = attempt_context.request;
  signal?.throwIfAborted();
  await wait_unless_aborted(limiter.wait_for_turn(), signal);
  attempt_context.state.attempt_count += 1;
  const variant = pick_variant(attempt_context.request.variant_ladder, attempt_context.state.variant_index);
  let transport_response: transport_response;
  try {
    transport_response = await wait_unless_aborted(transport(build_transport_request(attempt_context.request, variant)), signal);
  } catch (failure) {
    signal?.throwIfAborted();
    return classify_transport_failure(failure);
  }
  limiter.note_response(transport_response);
  return classify_anilist_response({ status: transport_response.status, body_text: transport_response.body_text });
}

async function run_until_finished(attempt_context: attempt_context): Promise<pipeline_outcome> {
  let decision: step_decision;
  do {
    const classified = await send_attempt(attempt_context);
    decision = STEP_DECIDERS[classified.response_class]({
      classified,
      state: attempt_context.state,
      variant_ladder: attempt_context.request.variant_ladder,
    });
    if (is_retry_decision(decision) && decision.backoff_milliseconds > NO_BACKOFF_MILLISECONDS) {
      await wait_unless_aborted(
        attempt_context.options.sleep_milliseconds(decision.backoff_milliseconds),
        attempt_context.request.signal,
      );
    }
  } while (is_retry_decision(decision));
  return decision;
}

function create_attempt_state(winning_variant_indexes: ReadonlyMap<string, number>, request: pipeline_request): attempt_state {
  const remembered_index = winning_variant_indexes.get(request.request_kind) ?? FIRST_VARIANT_INDEX;
  return {
    variant_index: Math.min(remembered_index, request.variant_ladder.length - 1),
    outage_retry_count: 0,
    rate_limited_retry_count: 0,
    attempt_count: 0,
  };
}

export function create_anilist_request_pipeline(options: anilist_request_pipeline_options): anilist_request_pipeline {
  const winning_variant_indexes = new Map<string, number>();
  return {
    send_request: async (request) => {
      const state = create_attempt_state(winning_variant_indexes, request);
      const outcome = await run_until_finished({ options, request, state });
      if (outcome.outcome_kind === RESPONSE_CLASS_DATA) {
        winning_variant_indexes.set(request.request_kind, state.variant_index);
      }
      return outcome;
    },
  };
}

/** What every single request of a fetch needs, whatever it asks for. */
export interface anilist_question_options {
  readonly pipeline: anilist_request_pipeline;
  /** Receives the messages of a partial answer (T7); the caller redacts tokens before it logs them. */
  readonly log_error_messages: (error_messages: readonly string[]) => void;
  /** Checked before every request, so a cancelled run sends nothing further. */
  readonly signal?: AbortSignal | undefined;
}

/** Sends one question and logs the messages of its answer. */
export async function send_logged_request(options: anilist_question_options, request: Omit<pipeline_request, 'signal'>): Promise<pipeline_outcome> {
  const outcome = await options.pipeline.send_request({ ...request, signal: options.signal });
  if (outcome.error_messages.length > 0) {
    options.log_error_messages(outcome.error_messages);
  }
  return outcome;
}
