import { describe, expect, it, vi } from 'vitest';
import {
  create_anilist_rate_limiter,
  create_rate_limit_rpc_handlers,
  create_remote_rate_limiter,
} from '../index';
import type { anilist_rate_limiter } from '../index';
import { MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_SECOND } from '../time/time_constants';
import { connect_caller } from '../worker_rpc/worker_rpc_test_support';
import { HEADER_RETRY_AFTER, INITIAL_REQUESTS_PER_MINUTE } from './anilist_rate_limit_constants';
import { HTTP_STATUS_TOO_MANY_REQUESTS } from './anilist_request_constants';
import { create_answer, create_fake_timeline, measure_gaps_between_sends } from './anilist_request_test_support';
import type { fake_timeline } from './anilist_request_test_support';

const TIMELINE_START_MILLISECONDS = 5_000_000;
const REQUESTS_PER_WORKER = 20;
const WORKER_COUNT = 2;
const RETRY_AFTER_SECONDS = 30;
const FIRST_WORKER_LABEL = 'worker_one';
const SECOND_WORKER_LABEL = 'worker_two';
const NOTE_FAILURE_TEXT = 'owner refused the note on purpose';
const SPACING_MILLISECONDS = Math.ceil(MILLISECONDS_PER_MINUTE / INITIAL_REQUESTS_PER_MINUTE);

interface recorded_grant {
  readonly worker_label: string;
  readonly granted_at_milliseconds: number;
}

interface owner_log {
  readonly grants: recorded_grant[];
  readonly noted_statuses: number[];
}

interface two_worker_setup {
  readonly fake_timeline: fake_timeline;
  readonly log: owner_log;
  readonly first_worker: anilist_rate_limiter;
  readonly second_worker: anilist_rate_limiter;
}

/** Wraps the one real limiter so the test sees, in order, when each worker was let through. */
function create_recording_limiter(
  owner_limiter: anilist_rate_limiter,
  timeline: fake_timeline,
  worker_label: string,
  log: owner_log,
): anilist_rate_limiter {
  return {
    wait_for_turn: async () => {
      await owner_limiter.wait_for_turn();
      log.grants.push({ worker_label, granted_at_milliseconds: timeline.read_clock_milliseconds() });
    },
    note_response: (response) => {
      log.noted_statuses.push(response.status);
      owner_limiter.note_response(response);
    },
  };
}

function connect_worker(owner_side_limiter: anilist_rate_limiter): anilist_rate_limiter {
  return create_remote_rate_limiter(connect_caller(create_rate_limit_rpc_handlers(owner_side_limiter)));
}

function create_two_worker_setup(): two_worker_setup {
  const timeline = create_fake_timeline(TIMELINE_START_MILLISECONDS);
  const owner_limiter = create_anilist_rate_limiter(timeline);
  const log: owner_log = { grants: [], noted_statuses: [] };
  return {
    fake_timeline: timeline,
    log,
    first_worker: connect_worker(create_recording_limiter(owner_limiter, timeline, FIRST_WORKER_LABEL, log)),
    second_worker: connect_worker(create_recording_limiter(owner_limiter, timeline, SECOND_WORKER_LABEL, log)),
  };
}

function create_blocked_answer(): ReturnType<typeof create_answer> {
  return create_answer(HTTP_STATUS_TOO_MANY_REQUESTS, '', { [HEADER_RETRY_AFTER]: String(RETRY_AFTER_SECONDS) });
}

async function request_all_turns_at_once(worker: anilist_rate_limiter): Promise<void> {
  await Promise.all(Array.from({ length: REQUESTS_PER_WORKER }, () => worker.wait_for_turn()));
}

function count_grants_of_worker(grants: readonly recorded_grant[], worker_label: string): number {
  return grants.filter((grant) => grant.worker_label === worker_label).length;
}

function count_most_grants_in_window(grant_times: readonly number[], window_milliseconds: number): number {
  const sorted_times = [...grant_times].sort((earlier, later) => earlier - later);
  let most_grants = 0;
  let window_start_index = 0;
  sorted_times.forEach((grant_time, window_end_index) => {
    while (grant_time - (sorted_times[window_start_index] ?? grant_time) >= window_milliseconds) {
      window_start_index += 1;
    }
    most_grants = Math.max(most_grants, window_end_index - window_start_index + 1);
  });
  return most_grants;
}

describe('one rate limit shared by two workers', () => {
  it('keeps the combined sends within the spacing and the per-minute limit', async () => {
    const setup = create_two_worker_setup();
    await Promise.all([request_all_turns_at_once(setup.first_worker), request_all_turns_at_once(setup.second_worker)]);
    const grant_times = setup.log.grants.map((grant) => grant.granted_at_milliseconds);
    expect(grant_times).toHaveLength(WORKER_COUNT * REQUESTS_PER_WORKER);
    expect(count_grants_of_worker(setup.log.grants, FIRST_WORKER_LABEL)).toBe(REQUESTS_PER_WORKER);
    expect(count_grants_of_worker(setup.log.grants, SECOND_WORKER_LABEL)).toBe(REQUESTS_PER_WORKER);
    expect(Math.min(...measure_gaps_between_sends(grant_times))).toBeGreaterThanOrEqual(SPACING_MILLISECONDS);
    expect(count_most_grants_in_window(grant_times, MILLISECONDS_PER_MINUTE)).toBeLessThanOrEqual(
      INITIAL_REQUESTS_PER_MINUTE,
    );
  });

  it('makes the second worker wait out a Retry-After that only the first worker saw', async () => {
    const setup = create_two_worker_setup();
    await setup.first_worker.wait_for_turn();
    setup.first_worker.note_response(create_blocked_answer());
    await vi.waitFor(() => {
      expect(setup.log.noted_statuses).toEqual([HTTP_STATUS_TOO_MANY_REQUESTS]);
    });
    await setup.second_worker.wait_for_turn();
    const waited_milliseconds = setup.fake_timeline.read_clock_milliseconds() - TIMELINE_START_MILLISECONDS;
    expect(waited_milliseconds).toBeGreaterThanOrEqual(RETRY_AFTER_SECONDS * MILLISECONDS_PER_SECOND);
  });

  it('refuses the next turn once when a response note was not accepted by the owner', async () => {
    const note_rejecting_limiter: anilist_rate_limiter = {
      wait_for_turn: () => Promise.resolve(),
      note_response: () => {
        throw new Error(NOTE_FAILURE_TEXT);
      },
    };
    const worker = connect_worker(note_rejecting_limiter);
    worker.note_response(create_blocked_answer());
    await worker.wait_for_turn();
    await expect(worker.wait_for_turn()).rejects.toThrow(NOTE_FAILURE_TEXT);
    await expect(worker.wait_for_turn()).resolves.toBeUndefined();
  });
});
