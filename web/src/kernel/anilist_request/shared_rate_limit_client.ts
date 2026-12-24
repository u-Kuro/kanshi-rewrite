import type { rpc_caller } from '../worker_rpc/rpc_caller';
import type { anilist_rate_limiter, rate_limited_response } from './anilist_rate_limiter';
import {
  EMPTY_MESSAGE,
  RATE_LIMIT_FORWARDED_HEADER_NAMES,
  note_response_method,
  wait_for_turn_method,
} from './shared_rate_limit_contract';
import type { header_pair } from './shared_rate_limit_contract';

const NOTE_FAILURE_MESSAGE = 'The rate limit owner did not accept a response note.';

function read_forwarded_header_pair(response: rate_limited_response, header_name: string): header_pair[] {
  const header_value = response.headers.get(header_name);
  return header_value === null ? [] : [[header_name, header_value]];
}

function collect_forwarded_header_pairs(response: rate_limited_response): header_pair[] {
  return RATE_LIMIT_FORWARDED_HEADER_NAMES.flatMap((header_name) => read_forwarded_header_pair(response, header_name));
}

function describe_note_failure(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(NOTE_FAILURE_MESSAGE);
}

/**
 * The limiter of a worker that does not own the limit. A note that never reached the owner could hide a 429,
 * so the next turn is refused with that failure instead of letting a request go out unchecked.
 */
export function create_remote_rate_limiter(owner_caller: rpc_caller): anilist_rate_limiter {
  let unreported_note_failure: Error | undefined;
  return {
    wait_for_turn: async () => {
      if (unreported_note_failure !== undefined) {
        const failure = unreported_note_failure;
        unreported_note_failure = undefined;
        throw failure;
      }
      await owner_caller.call(wait_for_turn_method, EMPTY_MESSAGE);
    },
    note_response: (response) => {
      owner_caller
        .call(note_response_method, { status: response.status, header_pairs: collect_forwarded_header_pairs(response) })
        .catch((cause: unknown) => {
          unreported_note_failure = describe_note_failure(cause);
        });
    },
  };
}
