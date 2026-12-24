import {
  CONNECTIVITY_OFFLINE,
  CONNECTIVITY_ONLINE_VIA_FALLBACK,
  CONNECTIVITY_ONLINE_VIA_OWN_HOST,
} from './connectivity_constants';
import { find_first_result } from '../sequence/find_first_result';

/**
 * Resolves true when any HTTP answer arrived, whatever its status. False or a throw means no answer
 * (offline, DNS failure, timeout). The real fetch adapter owns the timeout, so this module needs no clock.
 */
export type connectivity_probe = (probe_url: string) => Promise<boolean>;

export interface connectivity_options {
  readonly own_host_probe_url: string;
  /** Tried in order after our own host failed; empty on the web. */
  readonly fallback_probe_urls: readonly string[];
  readonly probe: connectivity_probe;
}

export type connectivity_result =
  | { readonly result_kind: typeof CONNECTIVITY_ONLINE_VIA_OWN_HOST; readonly answered_url: string }
  | { readonly result_kind: typeof CONNECTIVITY_ONLINE_VIA_FALLBACK; readonly answered_url: string }
  | { readonly result_kind: typeof CONNECTIVITY_OFFLINE };

async function has_answer(probe: connectivity_probe, probe_url: string): Promise<boolean> {
  try {
    return await probe(probe_url);
  } catch {
    return false;
  }
}

export async function check_connectivity(options: connectivity_options): Promise<connectivity_result> {
  if (await has_answer(options.probe, options.own_host_probe_url)) {
    return { result_kind: CONNECTIVITY_ONLINE_VIA_OWN_HOST, answered_url: options.own_host_probe_url };
  }
  // One URL at a time on purpose: it stops at the first answer, so a working connection costs one request.
  const answering_fallback_url = await find_first_result(options.fallback_probe_urls, async (probe_url) =>
    (await has_answer(options.probe, probe_url)) ? probe_url : undefined,
  );
  return answering_fallback_url === undefined
    ? { result_kind: CONNECTIVITY_OFFLINE }
    : { result_kind: CONNECTIVITY_ONLINE_VIA_FALLBACK, answered_url: answering_fallback_url };
}
