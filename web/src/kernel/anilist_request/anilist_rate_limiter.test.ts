import { describe, expect, it } from 'vitest';
import {
  FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS,
  HEADER_RATE_LIMIT_LIMIT,
  HEADER_RATE_LIMIT_REMAINING,
  HEADER_RATE_LIMIT_RESET,
  HEADER_RETRY_AFTER,
  MAXIMUM_RESET_WAIT_MILLISECONDS,
} from './anilist_rate_limit_constants';
import { create_anilist_rate_limiter } from './anilist_rate_limiter';
import type { anilist_rate_limiter, anilist_rate_limiter_options, rate_limited_response } from './anilist_rate_limiter';
import { HTTP_STATUS_OK, HTTP_STATUS_TOO_MANY_REQUESTS } from './anilist_request_constants';
import { MILLISECONDS_PER_SECOND } from '../time/time_constants';

const CLOCK_START_SECONDS = 1_700_000_000;
const CLOCK_START_MILLISECONDS = CLOCK_START_SECONDS * MILLISECONDS_PER_SECOND;
const NORMAL_LIMIT = 90;
const NORMAL_REMAINING = 89;
const NORMAL_SPACING_MILLISECONDS = 667;
const DEGRADED_LIMIT = 30;
const DEGRADED_REMAINING = 29;
const DEGRADED_SPACING_MILLISECONDS = 2000;
const RETRY_AFTER_SECONDS = 60;
const RETRY_AFTER_MILLISECONDS = RETRY_AFTER_SECONDS * MILLISECONDS_PER_SECOND;
const SHORT_WAIT_SECONDS = 10;
const MEDIUM_WAIT_SECONDS = 30;
const MEDIUM_WAIT_MILLISECONDS = MEDIUM_WAIT_SECONDS * MILLISECONDS_PER_SECOND;
const ONE_HOUR_SECONDS = 3600;
const SECONDS_ALREADY_PAST = 5;
const WORKER_COUNT = 2;
const TURNS_PER_WORKER = 2;
const BLOCKING_STATUS = HTTP_STATUS_TOO_MANY_REQUESTS;

interface blocking_case {
  readonly description: string;
  readonly status: number;
  readonly header_values: Record<string, string>;
  readonly expected_wait_milliseconds: number;
}

interface test_rig {
  readonly clock: anilist_rate_limiter_options;
  readonly limiter: anilist_rate_limiter;
}

function seconds_from_start(seconds: number): string {
  return String(CLOCK_START_SECONDS + seconds);
}

function create_response(status: number, header_values: Record<string, string>): rate_limited_response {
  return { status, headers: new Headers(header_values) };
}

function create_limit_response(limit: number, remaining: number): rate_limited_response {
  return create_response(HTTP_STATUS_OK, { [HEADER_RATE_LIMIT_LIMIT]: String(limit), [HEADER_RATE_LIMIT_REMAINING]: String(remaining) });
}

function create_case(description: string, header_values: Record<string, string>, expected_wait_milliseconds: number, status: number = BLOCKING_STATUS): blocking_case {
  return { description, status, header_values, expected_wait_milliseconds };
}

const RETRY_AFTER_HEADER_VALUES = { [HEADER_RETRY_AFTER]: String(RETRY_AFTER_SECONDS) };
const MEDIUM_RESET_HEADER_VALUES = { [HEADER_RATE_LIMIT_RESET]: seconds_from_start(MEDIUM_WAIT_SECONDS) };
const RETRY_AFTER_RESPONSE = create_response(BLOCKING_STATUS, RETRY_AFTER_HEADER_VALUES);

const BLOCKING_CASES: readonly blocking_case[] = [
  create_case('Retry-After only', RETRY_AFTER_HEADER_VALUES, RETRY_AFTER_MILLISECONDS),
  create_case('Reset only', MEDIUM_RESET_HEADER_VALUES, MEDIUM_WAIT_MILLISECONDS),
  create_case('Retry-After longer than Reset', { ...RETRY_AFTER_HEADER_VALUES, [HEADER_RATE_LIMIT_RESET]: seconds_from_start(SHORT_WAIT_SECONDS) }, RETRY_AFTER_MILLISECONDS),
  create_case('Reset longer than Retry-After', { [HEADER_RETRY_AFTER]: String(SHORT_WAIT_SECONDS), ...MEDIUM_RESET_HEADER_VALUES }, MEDIUM_WAIT_MILLISECONDS),
  create_case('no headers at all', {}, FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS),
  create_case('unreadable Retry-After', { [HEADER_RETRY_AFTER]: 'soon' }, FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS),
  create_case('Reset an hour away is capped', { [HEADER_RATE_LIMIT_RESET]: seconds_from_start(ONE_HOUR_SECONDS) }, MAXIMUM_RESET_WAIT_MILLISECONDS),
  create_case('Reset in the past (device clock ahead)', { [HEADER_RATE_LIMIT_RESET]: seconds_from_start(-SECONDS_ALREADY_PAST) }, FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS),
  create_case('remaining 0 on a 200 with Reset', { [HEADER_RATE_LIMIT_REMAINING]: '0', ...MEDIUM_RESET_HEADER_VALUES }, MEDIUM_WAIT_MILLISECONDS, HTTP_STATUS_OK),
  create_case('remaining 0 on a 200 without Reset', { [HEADER_RATE_LIMIT_REMAINING]: '0' }, FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS, HTTP_STATUS_OK),
];

/** Sleeping moves the fake clock forward, so a test never really waits. */
function create_test_clock(): anilist_rate_limiter_options {
  let now_milliseconds = CLOCK_START_MILLISECONDS;
  return {
    read_clock_milliseconds: () => now_milliseconds,
    sleep_milliseconds: (duration_milliseconds) => {
      now_milliseconds += duration_milliseconds;
      return Promise.resolve();
    },
  };
}

function create_test_rig(): test_rig {
  const clock = create_test_clock();
  return { clock, limiter: create_anilist_rate_limiter(clock) };
}

/** Claims one turn, then notes each response and claims the next turn; returns the wait before each later turn. */
async function measure_waits_between_turns(responses: readonly rate_limited_response[]): Promise<number[]> {
  const { clock, limiter } = create_test_rig();
  await limiter.wait_for_turn();
  const waits: number[] = [];
  for (const response of responses) {
    const previous_sent_at = clock.read_clock_milliseconds();
    limiter.note_response(response);
    await limiter.wait_for_turn();
    waits.push(clock.read_clock_milliseconds() - previous_sent_at);
  }
  return waits;
}

async function expect_wait_after_response(response: rate_limited_response, expected_wait_milliseconds: number): Promise<void> {
  expect(await measure_waits_between_turns([response])).toEqual([expected_wait_milliseconds]);
}

describe('anilist rate limiter', () => {
  it('spaces the second turn by the first guess of 30 per minute when the answer says nothing', async () => {
    await expect_wait_after_response(create_response(HTTP_STATUS_OK, {}), DEGRADED_SPACING_MILLISECONDS);
  });

  it('T5: spacing follows limit 90 then 30, then a 429 with Retry-After 60 blocks for a minute', async () => {
    const waits = await measure_waits_between_turns([
      create_limit_response(NORMAL_LIMIT, NORMAL_REMAINING),
      create_limit_response(DEGRADED_LIMIT, DEGRADED_REMAINING),
      RETRY_AFTER_RESPONSE,
    ]);
    expect(waits).toEqual([NORMAL_SPACING_MILLISECONDS, DEGRADED_SPACING_MILLISECONDS, RETRY_AFTER_MILLISECONDS]);
  });

  it('serves the first turn at once and, for two workers sharing one limiter, spaces every turn from the one before', async () => {
    const { clock, limiter } = create_test_rig();
    const sent_times: number[] = [];
    async function run_worker(): Promise<void> {
      for (let turn_number = 0; turn_number < TURNS_PER_WORKER; turn_number += 1) {
        await limiter.wait_for_turn();
        sent_times.push(clock.read_clock_milliseconds());
      }
    }
    await Promise.all(Array.from({ length: WORKER_COUNT }, run_worker));
    const expected_times = Array.from({ length: WORKER_COUNT * TURNS_PER_WORKER }, (_unused, turn_index) => CLOCK_START_MILLISECONDS + turn_index * DEGRADED_SPACING_MILLISECONDS);
    expect(sent_times).toEqual(expected_times);
  });

  it.each(BLOCKING_CASES)('waits $expectedWaitMilliseconds ms after: $description', async (blocking_case) => {
    await expect_wait_after_response(create_response(blocking_case.status, blocking_case.header_values), blocking_case.expected_wait_milliseconds);
  });

  it.each([{ limit_text: 'many' }, { limit_text: '0' }])('keeps the earlier spacing when the limit header says "$limitText"', async ({ limit_text }) => {
    await expect_wait_after_response(create_response(HTTP_STATUS_OK, { [HEADER_RATE_LIMIT_LIMIT]: limit_text }), DEGRADED_SPACING_MILLISECONDS);
  });

  it('a 429 that arrives while a turn is waiting extends that wait', async () => {
    const clock = create_test_clock();
    let blocking_answer_sent = false;
    const limiter = create_anilist_rate_limiter({
      read_clock_milliseconds: clock.read_clock_milliseconds,
      sleep_milliseconds: async (duration_milliseconds) => {
        await clock.sleep_milliseconds(duration_milliseconds);
        if (!blocking_answer_sent) {
          blocking_answer_sent = true;
          limiter.note_response(RETRY_AFTER_RESPONSE);
        }
      },
    });
    await limiter.wait_for_turn();
    const first_sent_at = clock.read_clock_milliseconds();
    await limiter.wait_for_turn();
    expect(clock.read_clock_milliseconds() - first_sent_at).toBe(DEGRADED_SPACING_MILLISECONDS + RETRY_AFTER_MILLISECONDS);
  });
});
