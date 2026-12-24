import type { pipeline_request } from './anilist_pipeline_contract';
import { QUERY_VARIANT_LABEL_CURRENT, RESPONSE_CLASS_DATA } from '../index';
import type { anilist_request_pipeline, answered_outcome, failed_outcome, pipeline_outcome } from '../index';

const SINGLE_ATTEMPT = 1;

/** An answered pipeline outcome that carries the given data. The overrides change single fields. */
export function answered_of(answered_data: unknown, overrides: Partial<answered_outcome> = {}): answered_outcome {
  return {
    outcome_kind: RESPONSE_CLASS_DATA,
    answered_data,
    error_messages: [],
    variant_label: QUERY_VARIANT_LABEL_CURRENT,
    degraded: false,
    attempt_count: SINGLE_ATTEMPT,
    ...overrides,
  };
}

export function failed_of(outcome_kind: failed_outcome['outcome_kind'], error_messages: readonly string[] = []): failed_outcome {
  return { outcome_kind, error_messages, attempt_count: SINGLE_ATTEMPT };
}

/**
 * A pipeline that answers its requests with the scripted outcomes in order and records each request in sent_requests.
 * A request beyond the script rejects, which fails the test that sent it.
 */
export function scripted_pipeline_of(
  scripted_outcomes: readonly pipeline_outcome[],
  sent_requests: pipeline_request[] = [],
): anilist_request_pipeline {
  return {
    send_request: (request) => {
      const next_outcome = scripted_outcomes[sent_requests.length];
      sent_requests.push(request);
      return next_outcome === undefined ? Promise.reject(new Error('the scripted pipeline ran out of outcomes')) : Promise.resolve(next_outcome);
    },
  };
}

/** The token each sent request carried, in order. */
export function sent_tokens_of(sent_requests: readonly pipeline_request[]): readonly (string | null)[] {
  return sent_requests.map((request) => request.access_token);
}

/** A token shaped like AniList's, carrying only the expiry the app reads from it. */
export function test_token_expiring_at(expiry_seconds: number): string {
  return ['header', btoa(JSON.stringify({ exp: expiry_seconds })).replaceAll('=', ''), 'signature'].join('.');
}
