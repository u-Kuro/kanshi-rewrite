import { describe, expect, it } from 'vitest';
import { check_connectivity } from './connectivity_check';
import type { connectivity_probe, connectivity_result } from './connectivity_check';
import {
  CONNECTIVITY_OFFLINE,
  CONNECTIVITY_ONLINE_VIA_FALLBACK,
  CONNECTIVITY_ONLINE_VIA_OWN_HOST,
  PHONE_FALLBACK_PROBE_URLS,
} from './connectivity_constants';

const OWN_HOST_PROBE_URL = 'https://own-host.example/ping';
const FIRST_FALLBACK_URL = 'https://first-fallback.example/ping';
const SECOND_FALLBACK_URL = 'https://second-fallback.example/ping';
const THIRD_FALLBACK_URL = 'https://third-fallback.example/ping';
const FALLBACK_URLS: readonly string[] = [FIRST_FALLBACK_URL, SECOND_FALLBACK_URL, THIRD_FALLBACK_URL];
const NETWORK_FAILURE_TEXT = 'network failure on purpose';
const PHONE_FALLBACK_COUNT = 3;
const SECURE_URL_PREFIX = 'https://';

interface scripted_probe {
  readonly probe: connectivity_probe;
  readonly visited_urls: string[];
}

/** Answers true for the listed URLs, throws for the failing ones (a network failure) and answers false for the rest. */
function create_scripted_probe(
  answering_urls: readonly string[],
  throwing_urls: readonly string[] = [],
): scripted_probe {
  const visited_urls: string[] = [];
  const probe: connectivity_probe = (probe_url) => {
    visited_urls.push(probe_url);
    return throwing_urls.includes(probe_url)
      ? Promise.reject(new Error(NETWORK_FAILURE_TEXT))
      : Promise.resolve(answering_urls.includes(probe_url));
  };
  return { probe, visited_urls };
}

async function expect_check(
  scripted: scripted_probe,
  fallback_probe_urls: readonly string[],
  expected_result: connectivity_result,
  expected_visited_urls: readonly string[],
): Promise<void> {
  const result = await check_connectivity({
    own_host_probe_url: OWN_HOST_PROBE_URL,
    fallback_probe_urls,
    probe: scripted.probe,
  });
  expect(result).toEqual(expected_result);
  expect(scripted.visited_urls).toEqual(expected_visited_urls);
}

describe('connectivity check', () => {
  it('is online through our own host with one request and no fallback traffic', async () => {
    await expect_check(
      create_scripted_probe([OWN_HOST_PROBE_URL]),
      FALLBACK_URLS,
      { result_kind: CONNECTIVITY_ONLINE_VIA_OWN_HOST, answered_url: OWN_HOST_PROBE_URL },
      [OWN_HOST_PROBE_URL],
    );
  });

  it('is online through the first fallback that answers when our own host fails', async () => {
    await expect_check(
      create_scripted_probe([SECOND_FALLBACK_URL], [FIRST_FALLBACK_URL]),
      FALLBACK_URLS,
      { result_kind: CONNECTIVITY_ONLINE_VIA_FALLBACK, answered_url: SECOND_FALLBACK_URL },
      [OWN_HOST_PROBE_URL, FIRST_FALLBACK_URL, SECOND_FALLBACK_URL],
    );
  });

  it('is offline when our own host and every fallback fail, by answer or by throw', async () => {
    await expect_check(
      create_scripted_probe([], [THIRD_FALLBACK_URL]),
      FALLBACK_URLS,
      { result_kind: CONNECTIVITY_OFFLINE },
      [OWN_HOST_PROBE_URL, ...FALLBACK_URLS],
    );
  });

  it('is offline after one request when there are no fallbacks, as on the web', async () => {
    await expect_check(
      create_scripted_probe([FIRST_FALLBACK_URL]),
      [],
      { result_kind: CONNECTIVITY_OFFLINE },
      [OWN_HOST_PROBE_URL],
    );
  });
});

describe('phone fallback probe urls', () => {
  it('lists three different secure urls (reachability is UNVERIFIED until P8e)', () => {
    expect(PHONE_FALLBACK_PROBE_URLS).toHaveLength(PHONE_FALLBACK_COUNT);
    expect(new Set(PHONE_FALLBACK_PROBE_URLS).size).toBe(PHONE_FALLBACK_COUNT);
    expect(PHONE_FALLBACK_PROBE_URLS.every((probe_url) => probe_url.startsWith(SECURE_URL_PREFIX))).toBe(true);
  });
});
