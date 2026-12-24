import { describe, expect, test } from 'vitest';
import { create_fetch_anilist_transport, type fetch_sender } from './anilist_fetch_transport';
import { HEADER_AUTHORIZATION, HEADER_CONTENT_TYPE, JSON_MEDIA_TYPE, REFUSED_REDIRECT_MESSAGE } from './anilist_fetch_transport_constants';
import type { transport_request } from './anilist_pipeline_contract';
import { HEADER_RETRY_AFTER } from './anilist_rate_limit_constants';
import { ANILIST_GRAPHQL_URL } from './anilist_request_constants';

const BODY_TEXT = '{"query":"{ Viewer { id } }"}';
const ANSWER_TEXT = '{"data":{}}';
const ACCESS_TOKEN = 'token-of-the-test';
const ANSWER_STATUS = 429;
const RETRY_AFTER_TEXT = '60';
const ANONYMOUS_REQUEST: transport_request = { url: ANILIST_GRAPHQL_URL, body_text: BODY_TEXT, access_token: null };

interface sent_fetch {
  readonly request_url: string;
  readonly settings: RequestInit;
}

interface redirect_case {
  readonly title: string;
  readonly response_url: string;
  readonly expected_allowed: boolean;
}

const REDIRECT_CASES: readonly redirect_case[] = [
  { title: 'takes a redirected answer of the same origin', response_url: `${ANILIST_GRAPHQL_URL}/graphql`, expected_allowed: true },
  { title: 'refuses a redirected answer of another origin', response_url: 'https://evil.example/graphql', expected_allowed: false },
];

function create_answer(): Response {
  return new Response(ANSWER_TEXT, { status: ANSWER_STATUS, headers: { [HEADER_RETRY_AFTER]: RETRY_AFTER_TEXT } });
}

function create_recording_sender(response: Response): { sent_fetches: sent_fetch[]; send_fetch: fetch_sender } {
  const sent_fetches: sent_fetch[] = [];
  return {
    sent_fetches,
    send_fetch: (request_url, settings) => {
      sent_fetches.push({ request_url, settings });
      return Promise.resolve(response);
    },
  };
}

async function read_sent_settings(request: transport_request): Promise<RequestInit | undefined> {
  const { sent_fetches, send_fetch } = create_recording_sender(create_answer());
  await create_fetch_anilist_transport(send_fetch)(request);
  return sent_fetches[0]?.settings;
}

describe('fetch transport of the AniList requests', () => {
  test('posts the body as JSON without cookies or authorization for an anonymous request', async () => {
    const settings = await read_sent_settings(ANONYMOUS_REQUEST);
    const request_headers = new Headers(settings?.headers);
    expect(settings).toMatchObject({ method: 'POST', body: BODY_TEXT, credentials: 'omit' });
    expect(request_headers.get(HEADER_CONTENT_TYPE)).toBe(JSON_MEDIA_TYPE);
    expect(request_headers.has(HEADER_AUTHORIZATION)).toBe(false);
  });

  test('sends the access token as a bearer authorization', async () => {
    const settings = await read_sent_settings({ ...ANONYMOUS_REQUEST, access_token: ACCESS_TOKEN });
    expect(new Headers(settings?.headers).get(HEADER_AUTHORIZATION)).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  test('answers the status, the headers and the body text', async () => {
    const answer = await create_fetch_anilist_transport(create_recording_sender(create_answer()).send_fetch)(ANONYMOUS_REQUEST);
    expect(answer.status).toBe(ANSWER_STATUS);
    expect(answer.headers.get(HEADER_RETRY_AFTER)).toBe(RETRY_AFTER_TEXT);
    expect(answer.body_text).toBe(ANSWER_TEXT);
  });

  test('hands the abort signal to fetch, so aborting ends the request', async () => {
    const { signal } = new AbortController();
    const settings = await read_sent_settings({ ...ANONYMOUS_REQUEST, signal });
    expect(settings?.signal).toBe(signal);
  });

  test.each(REDIRECT_CASES)('$title', async ({ response_url, expected_allowed }) => {
    const response = Object.defineProperties(create_answer(), { redirected: { value: true }, url: { value: response_url } });
    const answer = create_fetch_anilist_transport(create_recording_sender(response).send_fetch)(ANONYMOUS_REQUEST);
    await (expected_allowed ? expect(answer).resolves.toMatchObject({ body_text: ANSWER_TEXT }) : expect(answer).rejects.toThrow(REFUSED_REDIRECT_MESSAGE));
  });
});
