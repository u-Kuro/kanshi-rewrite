import * as valibot from 'valibot';
import {
  FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS,
  HEADER_RATE_LIMIT_LIMIT,
  HEADER_RATE_LIMIT_REMAINING,
  HEADER_RATE_LIMIT_RESET,
  HEADER_RETRY_AFTER,
  INITIAL_REQUESTS_PER_MINUTE,
  MAXIMUM_RESET_WAIT_MILLISECONDS,
  NEVER_SENT_AT_MILLISECONDS,
  NON_NEGATIVE_INTEGER_TEXT_PATTERN,
} from './anilist_rate_limit_constants';
import { MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_SECOND } from '../time/time_constants';
import { HTTP_STATUS_TOO_MANY_REQUESTS } from './anilist_request_constants';

/** Own minimal shape so the limiter needs no DOM type and the Rust twin can mirror it. */
export interface rate_limit_headers {
  readonly get: (headerName: string) => string | null;
}

export interface rate_limited_response {
  readonly status: number;
  readonly headers: rate_limit_headers;
}

/** The clock and the sleep of one device; tests replace both with a fake timeline. */
export interface time_source {
  readonly read_clock_milliseconds: () => number;
  readonly sleep_milliseconds: (durationMilliseconds: number) => Promise<void>;
}

export type anilist_rate_limiter_options = time_source;

export interface anilist_rate_limiter {
  /** Resolves when the caller may send one request. Callers are served one by one, in call order. */
  readonly wait_for_turn: () => Promise<void>;
  /** Call for every answer, whatever its status. Reads the limit headers and, when blocked, the wait headers. */
  readonly note_response: (response: rate_limited_response) => void;
}

interface rate_limiter_state {
  requests_per_minute: number;
  last_sent_at_milliseconds: number;
  blocked_until_milliseconds: number;
}

const non_negative_integer_header_schema = valibot.pipe(
  valibot.string(),
  valibot.regex(NON_NEGATIVE_INTEGER_TEXT_PATTERN),
  valibot.transform(Number),
  valibot.safeInteger(),
);

function read_integer_header(headers: rate_limit_headers, header_name: string): number | undefined {
  const parsed_header = valibot.safeParse(non_negative_integer_header_schema, headers.get(header_name));
  return parsed_header.success ? parsed_header.output : undefined;
}

function is_known_wait(wait_milliseconds: number | undefined): wait_milliseconds is number {
  return wait_milliseconds !== undefined;
}

function read_retry_after_wait_milliseconds(headers: rate_limit_headers): number | undefined {
  const retry_after_seconds = read_integer_header(headers, HEADER_RETRY_AFTER);
  return retry_after_seconds === undefined ? undefined : retry_after_seconds * MILLISECONDS_PER_SECOND;
}

/** A reset time that is not in the future cannot be right while we are blocked (wrong device clock), so it counts as unusable. */
function read_reset_wait_milliseconds(headers: rate_limit_headers, now_milliseconds: number): number | undefined {
  const reset_seconds = read_integer_header(headers, HEADER_RATE_LIMIT_RESET);
  if (reset_seconds === undefined) {
    return undefined;
  }
  const until_reset_milliseconds = reset_seconds * MILLISECONDS_PER_SECOND - now_milliseconds;
  return until_reset_milliseconds > 0 ? Math.min(until_reset_milliseconds, MAXIMUM_RESET_WAIT_MILLISECONDS) : undefined;
}

function calculate_block_milliseconds(headers: rate_limit_headers, now_milliseconds: number): number {
  const known_waits = [
    read_retry_after_wait_milliseconds(headers),
    read_reset_wait_milliseconds(headers, now_milliseconds),
  ].filter(is_known_wait);
  return known_waits.length === 0 ? FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS : Math.max(...known_waits);
}

function is_blocking_response(response: rate_limited_response): boolean {
  return (
    response.status === HTTP_STATUS_TOO_MANY_REQUESTS ||
    read_integer_header(response.headers, HEADER_RATE_LIMIT_REMAINING) === 0
  );
}

function note_requests_per_minute(state: rate_limiter_state, headers: rate_limit_headers): void {
  const advertised_limit = read_integer_header(headers, HEADER_RATE_LIMIT_LIMIT);
  if (advertised_limit !== undefined && advertised_limit >= 1) {
    state.requests_per_minute = advertised_limit;
  }
}

function calculate_wait_milliseconds(state: rate_limiter_state, now_milliseconds: number): number {
  const spacing_milliseconds = Math.ceil(MILLISECONDS_PER_MINUTE / state.requests_per_minute);
  return Math.max(
    0,
    state.last_sent_at_milliseconds + spacing_milliseconds - now_milliseconds,
    state.blocked_until_milliseconds - now_milliseconds,
  );
}

/** Loops because a blocking answer may arrive from another caller while this one sleeps. */
async function wait_for_turn_to_start(state: rate_limiter_state, options: anilist_rate_limiter_options): Promise<void> {
  let wait_milliseconds: number;
  do {
    wait_milliseconds = calculate_wait_milliseconds(state, options.read_clock_milliseconds());
    if (wait_milliseconds > 0) {
      await options.sleep_milliseconds(wait_milliseconds);
    }
  } while (wait_milliseconds > 0);
  state.last_sent_at_milliseconds = options.read_clock_milliseconds();
}

export function create_anilist_rate_limiter(options: anilist_rate_limiter_options): anilist_rate_limiter {
  const state: rate_limiter_state = {
    requests_per_minute: INITIAL_REQUESTS_PER_MINUTE,
    last_sent_at_milliseconds: NEVER_SENT_AT_MILLISECONDS,
    blocked_until_milliseconds: 0,
  };
  let turn_queue_tail: Promise<void> = Promise.resolve();
  return {
    wait_for_turn: () => {
      const turn = turn_queue_tail.then(() => wait_for_turn_to_start(state, options));
      turn_queue_tail = turn.catch(() => undefined);
      return turn;
    },
    note_response: (response) => {
      note_requests_per_minute(state, response.headers);
      if (is_blocking_response(response)) {
        const now_milliseconds = options.read_clock_milliseconds();
        const blocked_until_milliseconds = now_milliseconds + calculate_block_milliseconds(response.headers, now_milliseconds);
        state.blocked_until_milliseconds = Math.max(state.blocked_until_milliseconds, blocked_until_milliseconds);
      }
    },
  };
}
