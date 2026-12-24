import { describe, expect, test } from 'vitest';
import { ANILIST_GRAPHQL_URL } from './anilist_request_constants';
import { is_redirect_allowed, resolve_endpoint_url } from './anilist_endpoint_policy';

const MIRROR_ENDPOINT_URL = 'https://mirror.example.net/graphql';

interface endpoint_case {
  readonly title: string;
  readonly manifest_endpoint_url: string | null;
  readonly carries_access_token: boolean;
  readonly expected_url: string;
}

interface redirect_case {
  readonly title: string;
  readonly redirect_url: string;
  readonly expected_allowed: boolean;
}

const ENDPOINT_CASES: readonly endpoint_case[] = [
  {
    title: 'an anonymous request without a manifest address uses the compiled-in address',
    manifest_endpoint_url: null,
    carries_access_token: false,
    expected_url: ANILIST_GRAPHQL_URL,
  },
  {
    title: 'an anonymous request follows an https manifest address',
    manifest_endpoint_url: MIRROR_ENDPOINT_URL,
    carries_access_token: false,
    expected_url: MIRROR_ENDPOINT_URL,
  },
  {
    title: 'an anonymous request ignores a manifest address that is not https',
    manifest_endpoint_url: 'http://mirror.example.net/graphql',
    carries_access_token: false,
    expected_url: ANILIST_GRAPHQL_URL,
  },
  {
    title: 'a request with a token never leaves the compiled-in address (T6)',
    manifest_endpoint_url: MIRROR_ENDPOINT_URL,
    carries_access_token: true,
    expected_url: ANILIST_GRAPHQL_URL,
  },
];

const REDIRECT_CASES: readonly redirect_case[] = [
  {
    title: 'a new path on the same host is followed',
    redirect_url: 'https://graphql.anilist.co/graphql',
    expected_allowed: true,
  },
  {
    title: 'another host is refused (T6)',
    redirect_url: 'https://graphql.anilist.co.evil.example/graphql',
    expected_allowed: false,
  },
  {
    title: 'a downgrade to http is refused',
    redirect_url: 'http://graphql.anilist.co/graphql',
    expected_allowed: false,
  },
  {
    title: 'text that is not an address is refused',
    redirect_url: 'not an address',
    expected_allowed: false,
  },
];

describe('anilist endpoint policy', () => {
  test.each(ENDPOINT_CASES)('$title', (endpoint_case) => {
    const resolved_url = resolve_endpoint_url({
      manifest_endpoint_url: endpoint_case.manifest_endpoint_url,
      carries_access_token: endpoint_case.carries_access_token,
    });
    expect(resolved_url).toBe(endpoint_case.expected_url);
  });

  test.each(REDIRECT_CASES)('$title', (redirect_case) => {
    expect(is_redirect_allowed(ANILIST_GRAPHQL_URL, redirect_case.redirect_url)).toBe(redirect_case.expected_allowed);
  });
});
