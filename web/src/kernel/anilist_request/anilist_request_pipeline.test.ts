import { describe, expect, test } from 'vitest';
import {
  MAXIMUM_OUTAGE_RETRIES,
  MAXIMUM_RATE_LIMITED_RETRIES,
  OUTAGE_BACKOFF_FIRST_MILLISECONDS,
  OUTAGE_BACKOFF_GROWTH_FACTOR,
  OUTCOME_ALL_VARIANTS_REJECTED,
  OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
  OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED,
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_ESSENTIAL,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
} from './anilist_pipeline_constants';
import type {
  pipeline_request,
  transport_response,
  failed_outcome_kind,
  query_variant_ladder,
  query_variant,
} from './anilist_pipeline_contract';
import { FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS, HEADER_RETRY_AFTER } from './anilist_rate_limit_constants';
import { create_anilist_rate_limiter } from './anilist_rate_limiter';
import { create_anilist_request_pipeline } from './anilist_request_pipeline';
import type { anilist_request_pipeline } from './anilist_request_pipeline';
import {
  ANILIST_GRAPHQL_URL,
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_OK,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_UNEXPECTED,
} from './anilist_request_constants';
import {
  create_answer,
  create_data_body,
  create_error_body,
  create_fake_timeline,
  create_scripted_transport,
  measure_gaps_between_sends,
  read_sent_query_text,
  repeat_answer,
} from './anilist_request_test_support';
import type { scripted_step, scripted_transport } from './anilist_request_test_support';
import { MILLISECONDS_PER_SECOND } from '../time/time_constants';

const CLOCK_START_MILLISECONDS = 1_700_000_000_000;
const RETRY_AFTER_SECONDS = 60;
const RETRY_AFTER_MILLISECONDS = RETRY_AFTER_SECONDS * MILLISECONDS_PER_SECOND;
const OUTAGE_BACKOFF_SCHEDULE = Array.from(
  { length: MAXIMUM_OUTAGE_RETRIES },
  (_unused, retry_index) => OUTAGE_BACKOFF_FIRST_MILLISECONDS * OUTAGE_BACKOFF_GROWTH_FACTOR ** retry_index,
);

const MEDIA_REQUEST_KIND = 'media_page';
const USER_LIST_REQUEST_KIND = 'user_list';
const SIGNED_IN_TOKEN = 'token-for-the-pipeline-test';
const MIRROR_ENDPOINT_URL = 'https://mirror.example.org/graphql';

const CURRENT_QUERY_TEXT = 'query CurrentNames { Page { media { weightedScore } } }';
const PREVIOUS_QUERY_TEXT = 'query PreviousNames { Page { media { averageScore } } }';
const ESSENTIAL_QUERY_TEXT = 'query EssentialFields { Page { media { id } } }';

const REFUSED_MESSAGE = 'The pipeline test query text was refused.';
const UNAVAILABLE_MESSAGE = 'The service is down for the pipeline test.';
const RATE_LIMITED_MESSAGE = 'Too many requests in the pipeline test.';
const BLOCKED_MESSAGE = 'Your IP address was blocked by the pipeline test.';
const UNAUTHORIZED_MESSAGE = 'Not signed in for the pipeline test.';
const UNEXPECTED_MESSAGE = 'Nobody expected this pipeline test answer.';
const PARTIAL_MESSAGE = 'One entry failed in the pipeline test.';
const NETWORK_FAILURE_MESSAGE = 'The network failed in the pipeline test.';

const MEDIA_PAGE_DATA = { page: { media: [] } };

const CURRENT_VARIANT: query_variant = { variant_label: QUERY_VARIANT_LABEL_CURRENT, query_text: CURRENT_QUERY_TEXT, degrades_run: false };
const PREVIOUS_NAMES_VARIANT: query_variant = { variant_label: QUERY_VARIANT_LABEL_PREVIOUS_NAMES, query_text: PREVIOUS_QUERY_TEXT, degrades_run: false };
const ESSENTIAL_VARIANT: query_variant = { variant_label: QUERY_VARIANT_LABEL_ESSENTIAL, query_text: ESSENTIAL_QUERY_TEXT, degrades_run: true };
const MEDIA_LADDER: query_variant_ladder = [CURRENT_VARIANT, PREVIOUS_NAMES_VARIANT, ESSENTIAL_VARIANT];
const ALL_QUERY_TEXTS = [CURRENT_QUERY_TEXT, PREVIOUS_QUERY_TEXT, ESSENTIAL_QUERY_TEXT];

const SECOND_ATTEMPT_ON_CURRENT_TEXT = { variant_label: QUERY_VARIANT_LABEL_CURRENT, attempt_count: 2 };

const ANONYMOUS_MEDIA_REQUEST: pipeline_request = {
  request_kind: MEDIA_REQUEST_KIND,
  variant_ladder: MEDIA_LADDER,
  query_variables: { page_number: 1 },
  access_token: null,
  manifest_endpoint_url: null,
};

const REFUSED_ANSWER = create_answer(HTTP_STATUS_BAD_REQUEST, create_error_body(REFUSED_MESSAGE));
const MEDIA_ANSWER = create_answer(HTTP_STATUS_OK, create_data_body(MEDIA_PAGE_DATA));
const PARTIAL_ANSWER = create_answer(HTTP_STATUS_OK, create_data_body(MEDIA_PAGE_DATA, [PARTIAL_MESSAGE]));
const OUTAGE_ANSWER = create_answer(HTTP_STATUS_FORBIDDEN, create_error_body(UNAVAILABLE_MESSAGE));
const RATE_LIMITED_ANSWER = create_answer(
  HTTP_STATUS_TOO_MANY_REQUESTS,
  create_error_body(RATE_LIMITED_MESSAGE),
  { [HEADER_RETRY_AFTER]: String(RETRY_AFTER_SECONDS) },
);

interface pipeline_rig extends Pick<scripted_transport, 'sent_requests' | 'sent_at_milliseconds'> {
  readonly pipeline: anilist_request_pipeline;
  readonly backoff_sleeps: readonly number[];
}

function create_pipeline_rig(steps: readonly scripted_step[]): pipeline_rig {
  const timeline = create_fake_timeline(CLOCK_START_MILLISECONDS);
  const scripted = create_scripted_transport(steps, timeline.read_clock_milliseconds);
  const backoff_sleeps: number[] = [];
  const pipeline = create_anilist_request_pipeline({
    limiter: create_anilist_rate_limiter(timeline),
    transport: scripted.transport,
    sleep_milliseconds: async (duration_milliseconds) => {
      backoff_sleeps.push(duration_milliseconds);
      await timeline.sleep_milliseconds(duration_milliseconds);
    },
  });
  return { pipeline, sent_requests: scripted.sent_requests, sent_at_milliseconds: scripted.sent_at_milliseconds, backoff_sleeps };
}

interface terminal_case {
  readonly title: string;
  readonly answer: transport_response;
  readonly expected_kind: failed_outcome_kind;
}

const TERMINAL_CASES: readonly terminal_case[] = [
  {
    title: 'a rejected token is returned for re-authentication and never retried',
    answer: create_answer(HTTP_STATUS_UNAUTHORIZED, create_error_body(UNAUTHORIZED_MESSAGE)),
    expected_kind: RESPONSE_CLASS_AUTHENTICATION_FAILED,
  },
  {
    title: 'an IP block is terminal',
    answer: create_answer(HTTP_STATUS_FORBIDDEN, create_error_body(BLOCKED_MESSAGE)),
    expected_kind: RESPONSE_CLASS_IP_BLOCKED,
  },
  {
    title: 'an answer nobody expected is returned as it is',
    answer: create_answer(HTTP_STATUS_OK, create_error_body(UNEXPECTED_MESSAGE)),
    expected_kind: RESPONSE_CLASS_UNEXPECTED,
  },
];

function expect_sent_query_texts(rig: pipeline_rig, expected_query_texts: readonly string[]): void {
  expect(rig.sent_requests.map(read_sent_query_text)).toEqual(expected_query_texts);
}

async function expect_anonymous_outcome(rig: pipeline_rig, expected_shape: Readonly<Record<string, unknown>>): Promise<void> {
  expect(await rig.pipeline.send_request(ANONYMOUS_MEDIA_REQUEST)).toMatchObject(expected_shape);
}

function expect_no_backoff_sleeps(rig: pipeline_rig): void {
  expect(rig.backoff_sleeps).toEqual([]);
}

describe('variant ladder (T1)', () => {
  test('refused texts move down the ladder, the run is degraded, and the winner is remembered per kind', async () => {
    const rig = create_pipeline_rig([REFUSED_ANSWER, REFUSED_ANSWER, MEDIA_ANSWER, MEDIA_ANSWER, MEDIA_ANSWER]);
    const first_outcome = await rig.pipeline.send_request(ANONYMOUS_MEDIA_REQUEST);
    const second_outcome = await rig.pipeline.send_request(ANONYMOUS_MEDIA_REQUEST);
    const other_kind_outcome = await rig.pipeline.send_request({ ...ANONYMOUS_MEDIA_REQUEST, request_kind: USER_LIST_REQUEST_KIND });
    expect_sent_query_texts(rig, [...ALL_QUERY_TEXTS, ESSENTIAL_QUERY_TEXT, CURRENT_QUERY_TEXT]);
    expect(first_outcome).toMatchObject({ outcome_kind: RESPONSE_CLASS_DATA, variant_label: QUERY_VARIANT_LABEL_ESSENTIAL, degraded: true, attempt_count: MEDIA_LADDER.length });
    expect(second_outcome).toMatchObject({ variant_label: QUERY_VARIANT_LABEL_ESSENTIAL, attempt_count: 1 });
    expect(other_kind_outcome).toMatchObject({ variant_label: QUERY_VARIANT_LABEL_CURRENT, degraded: false });
  });

  test('the previous names answer without a degraded run', async () => {
    const rig = create_pipeline_rig([REFUSED_ANSWER, MEDIA_ANSWER]);
    await expect_anonymous_outcome(rig, { variant_label: QUERY_VARIANT_LABEL_PREVIOUS_NAMES, degraded: false });
  });

  test('every text refused ends the request after one try each', async () => {
    const rig = create_pipeline_rig(repeat_answer(REFUSED_ANSWER, MEDIA_LADDER.length + 1));
    await expect_anonymous_outcome(rig, { outcome_kind: OUTCOME_ALL_VARIANTS_REJECTED, error_messages: [REFUSED_MESSAGE], attempt_count: MEDIA_LADDER.length });
    expect_sent_query_texts(rig, ALL_QUERY_TEXTS);
  });

  test('a network failure never makes the pipeline leave a query text', async () => {
    const rig = create_pipeline_rig([new Error(NETWORK_FAILURE_MESSAGE), MEDIA_ANSWER]);
    await expect_anonymous_outcome(rig, SECOND_ATTEMPT_ON_CURRENT_TEXT);
    expect_sent_query_texts(rig, [CURRENT_QUERY_TEXT, CURRENT_QUERY_TEXT]);
    expect(rig.backoff_sleeps).toEqual([OUTAGE_BACKOFF_FIRST_MILLISECONDS]);
  });
});

describe('outage and rate limit (T5, T8)', () => {
  test('an outage backs off and stops after the named maximum, and a 403 is not an authentication failure', async () => {
    const rig = create_pipeline_rig(repeat_answer(OUTAGE_ANSWER, MAXIMUM_OUTAGE_RETRIES + 1));
    await expect_anonymous_outcome(rig, { outcome_kind: OUTCOME_OUTAGE_RETRIES_EXHAUSTED, attempt_count: MAXIMUM_OUTAGE_RETRIES + 1 });
    expect(rig.backoff_sleeps).toEqual(OUTAGE_BACKOFF_SCHEDULE);
  });

  test('a 429 waits inside the limiter and the same text is sent again', async () => {
    const rig = create_pipeline_rig([RATE_LIMITED_ANSWER, MEDIA_ANSWER]);
    await expect_anonymous_outcome(rig, SECOND_ATTEMPT_ON_CURRENT_TEXT);
    expect(measure_gaps_between_sends(rig.sent_at_milliseconds)).toEqual([RETRY_AFTER_MILLISECONDS]);
    expect_no_backoff_sleeps(rig);
  });

  test('a 429 that the browser only sees as a network failure is outlasted', async () => {
    const hidden_rate_limits = Array.from({ length: MAXIMUM_OUTAGE_RETRIES }, () => new Error(NETWORK_FAILURE_MESSAGE));
    const rig = create_pipeline_rig([...hidden_rate_limits, MEDIA_ANSWER]);
    await expect_anonymous_outcome(rig, { variant_label: QUERY_VARIANT_LABEL_CURRENT, attempt_count: MAXIMUM_OUTAGE_RETRIES + 1 });
    const waited_milliseconds = measure_gaps_between_sends(rig.sent_at_milliseconds).reduce((total, gap) => total + gap, 0);
    expect(waited_milliseconds).toBeGreaterThanOrEqual(FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS);
  });

  test('a 429 that never ends stops after the named maximum', async () => {
    const rig = create_pipeline_rig(repeat_answer(RATE_LIMITED_ANSWER, MAXIMUM_RATE_LIMITED_RETRIES + 1));
    await expect_anonymous_outcome(rig, { outcome_kind: OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED, attempt_count: MAXIMUM_RATE_LIMITED_RETRIES + 1 });
  });
});

describe('answers that end the request (T6, T7)', () => {
  test.each(TERMINAL_CASES)('$title', async ({ answer, expected_kind }) => {
    const rig = create_pipeline_rig([answer, MEDIA_ANSWER]);
    await expect_anonymous_outcome(rig, { outcome_kind: expected_kind, attempt_count: 1 });
    expect(rig.sent_requests).toHaveLength(1);
    expect_no_backoff_sleeps(rig);
  });

  test('a partial answer keeps its data and hands over its error messages', async () => {
    const rig = create_pipeline_rig([PARTIAL_ANSWER]);
    await expect_anonymous_outcome(rig, { answered_data: MEDIA_PAGE_DATA, error_messages: [PARTIAL_MESSAGE] });
  });

  test('only an anonymous request may follow the manifest address', async () => {
    const rig = create_pipeline_rig([MEDIA_ANSWER, MEDIA_ANSWER]);
    const with_manifest_address = { ...ANONYMOUS_MEDIA_REQUEST, manifest_endpoint_url: MIRROR_ENDPOINT_URL };
    await rig.pipeline.send_request(with_manifest_address);
    await rig.pipeline.send_request({ ...with_manifest_address, access_token: SIGNED_IN_TOKEN });
    const sent_urls = rig.sent_requests.map((sent_request) => sent_request.url);
    const sent_tokens = rig.sent_requests.map((sent_request) => sent_request.access_token);
    expect(sent_urls).toEqual([MIRROR_ENDPOINT_URL, ANILIST_GRAPHQL_URL]);
    expect(sent_tokens).toEqual([null, SIGNED_IN_TOKEN]);
  });
});
