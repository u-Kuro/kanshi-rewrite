import { describe, expect, test } from 'vitest';
import {
  GRAPHQL_DATA_MEMBER,
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_OK,
  HTTP_STATUS_SERVICE_UNAVAILABLE,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_VARIANT_REJECTED,
  RESPONSE_CLASS_RATE_LIMITED,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_OUTAGE,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_UNEXPECTED,
} from './anilist_request_constants';
import type { response_class } from './anilist_request_constants';
import { classify_anilist_response } from './anilist_response_classifier';

const MEDIA_PAGE_DATA = { page: { media: [{ media_id: 1 }] } };
const PARTIAL_FAILURE_MESSAGE = 'Partial failure';
const VALIDATION_MESSAGE = 'Cannot query field "weightedScore" on type "Media".';
const UNKNOWN_ARGUMENT_MESSAGE = 'Unknown argument "version" on field "Media.source".';
const INVALID_TOKEN_MESSAGE = 'Invalid token';
const UNAVAILABLE_MESSAGE = 'The API is currently unavailable';

function body_with(answered_data: unknown, messages: readonly string[]): string {
  return JSON.stringify({ [GRAPHQL_DATA_MEMBER]: answered_data, errors: messages.map((message) => ({ message })) });
}

const PARTIAL_ANSWER_BODY = body_with(MEDIA_PAGE_DATA, [PARTIAL_FAILURE_MESSAGE]);

interface classification_case {
  readonly title: string;
  readonly status: number;
  readonly body_text: string;
  readonly expected_class: response_class;
  readonly expected_messages: readonly string[];
}

const CLASSIFICATION_CASES: readonly classification_case[] = [
  {
    title: 'plain data is data',
    status: HTTP_STATUS_OK,
    body_text: body_with(MEDIA_PAGE_DATA, []),
    expected_class: RESPONSE_CLASS_DATA,
    expected_messages: [],
  },
  {
    title: 'data next to errors stays data and reports the messages (T7)',
    status: HTTP_STATUS_OK,
    body_text: PARTIAL_ANSWER_BODY,
    expected_class: RESPONSE_CLASS_DATA,
    expected_messages: [PARTIAL_FAILURE_MESSAGE],
  },
  {
    title: 'a 400 validation answer rejects the query variant (T1)',
    status: HTTP_STATUS_BAD_REQUEST,
    body_text: body_with(null, [VALIDATION_MESSAGE]),
    expected_class: RESPONSE_CLASS_VARIANT_REJECTED,
    expected_messages: [VALIDATION_MESSAGE],
  },
  {
    title: 'a validation message at status 200 without data rejects the variant (T4)',
    status: HTTP_STATUS_OK,
    body_text: body_with(null, [UNKNOWN_ARGUMENT_MESSAGE]),
    expected_class: RESPONSE_CLASS_VARIANT_REJECTED,
    expected_messages: [UNKNOWN_ARGUMENT_MESSAGE],
  },
  {
    title: 'status 429 is a rate limit whatever the body says',
    status: HTTP_STATUS_TOO_MANY_REQUESTS,
    body_text: '',
    expected_class: RESPONSE_CLASS_RATE_LIMITED,
    expected_messages: [],
  },
  {
    title: 'the token message at status 400 is an authentication failure, not a variant rejection',
    status: HTTP_STATUS_BAD_REQUEST,
    body_text: body_with(null, [INVALID_TOKEN_MESSAGE]),
    expected_class: RESPONSE_CLASS_AUTHENTICATION_FAILED,
    expected_messages: [INVALID_TOKEN_MESSAGE],
  },
  {
    title: 'status 401 is an authentication failure',
    status: HTTP_STATUS_UNAUTHORIZED,
    body_text: body_with(null, ['Unauthorized']),
    expected_class: RESPONSE_CLASS_AUTHENTICATION_FAILED,
    expected_messages: ['Unauthorized'],
  },
  {
    title: 'a 403 with a GraphQL error is an outage, never an authentication failure (T8)',
    status: HTTP_STATUS_FORBIDDEN,
    body_text: body_with(null, [UNAVAILABLE_MESSAGE]),
    expected_class: RESPONSE_CLASS_OUTAGE,
    expected_messages: [UNAVAILABLE_MESSAGE],
  },
  {
    title: 'a maintenance page that is not JSON is an outage (T8)',
    status: HTTP_STATUS_SERVICE_UNAVAILABLE,
    body_text: '<html><body>Back soon</body></html>',
    expected_class: RESPONSE_CLASS_OUTAGE,
    expected_messages: [],
  },
  {
    title: 'the manual IP block message is terminal (T8)',
    status: HTTP_STATUS_FORBIDDEN,
    body_text: 'Your IP address has been blocked because of too many requests.',
    expected_class: RESPONSE_CLASS_IP_BLOCKED,
    expected_messages: [],
  },
  {
    title: 'an empty answer at status 200 is unexpected',
    status: HTTP_STATUS_OK,
    body_text: JSON.stringify({}),
    expected_class: RESPONSE_CLASS_UNEXPECTED,
    expected_messages: [],
  },
];

describe('anilist response classification', () => {
  test.each(CLASSIFICATION_CASES)('$title', (test_case) => {
    const classified = classify_anilist_response({ status: test_case.status, body_text: test_case.body_text });
    expect(classified.response_class).toBe(test_case.expected_class);
    expect(classified.error_messages).toEqual(test_case.expected_messages);
  });

  test('hands the data member of a partial answer on unchanged', () => {
    const classified = classify_anilist_response({ status: HTTP_STATUS_OK, body_text: PARTIAL_ANSWER_BODY });
    expect(classified.answered_data).toEqual(MEDIA_PAGE_DATA);
  });
});
