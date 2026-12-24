import { bind_rpc_handler } from '../worker_rpc/rpc_method';
import type { rpc_handler_entry } from '../worker_rpc/rpc_method';
import type { anilist_rate_limiter, rate_limit_headers } from './anilist_rate_limiter';
import { EMPTY_MESSAGE, note_response_method, wait_for_turn_method } from './shared_rate_limit_contract';
import type { header_pair } from './shared_rate_limit_contract';

function normalize_header_name(header_name: string): string {
  return header_name.toLowerCase();
}

/** Same lookup rule as the browser Headers class: the name is matched without regard to letter case. */
function create_header_lookup(header_pairs: readonly header_pair[]): rate_limit_headers {
  const header_values_by_name = new Map(
    header_pairs.map(([header_name, header_value]) => [normalize_header_name(header_name), header_value] as const),
  );
  return { get: (header_name) => header_values_by_name.get(normalize_header_name(header_name)) ?? null };
}

/** Serve these on the port of every worker. All ports reach the one limiter, so its single queue orders every worker's turns. */
export function create_rate_limit_rpc_handlers(owner_limiter: anilist_rate_limiter): readonly rpc_handler_entry[] {
  return [
    bind_rpc_handler(wait_for_turn_method, async () => {
      await owner_limiter.wait_for_turn();
      return EMPTY_MESSAGE;
    }),
    bind_rpc_handler(note_response_method, (request) => {
      owner_limiter.note_response({ status: request.status, headers: create_header_lookup(request.header_pairs) });
      return EMPTY_MESSAGE;
    }),
  ];
}
