import type { connectivity_probe } from './connectivity_check';
import { CONNECTIVITY_PROBE_TIMEOUT_MILLISECONDS } from './connectivity_constants';
import type { file_fetch } from '../file_fetch/file_fetch';

/** Asks for the address anew, never from a cache: any HTTP answer within the time limit counts. */
export function create_fetch_connectivity_probe(fetch_file: file_fetch): connectivity_probe {
  return async (probe_url) => {
    await fetch_file(probe_url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(CONNECTIVITY_PROBE_TIMEOUT_MILLISECONDS) });
    return true;
  };
}
