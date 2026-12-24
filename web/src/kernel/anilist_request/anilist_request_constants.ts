export const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
/** The GraphQL variable every media list query uses for its MediaType value. */
export const MEDIA_TYPE_VARIABLE_NAME = 'mediaType';
export const HTTPS_PROTOCOL = 'https:';

export const HTTP_STATUS_OK = 200;
export const HTTP_STATUS_BAD_REQUEST = 400;
export const HTTP_STATUS_UNAUTHORIZED = 401;
export const HTTP_STATUS_FORBIDDEN = 403;
export const HTTP_STATUS_TOO_MANY_REQUESTS = 429;
export const HTTP_STATUS_FIRST_SERVER_ERROR = 500;
export const HTTP_STATUS_SERVICE_UNAVAILABLE = 503;
export const HTTP_STATUS_LAST_SERVER_ERROR = 599;

export const RESPONSE_CLASS_DATA = 'answered_with_data';
export const RESPONSE_CLASS_VARIANT_REJECTED = 'variant_rejected';
export const RESPONSE_CLASS_RATE_LIMITED = 'rate_limited';
export const RESPONSE_CLASS_AUTHENTICATION_FAILED = 'authentication_failed';
export const RESPONSE_CLASS_OUTAGE = 'outage';
export const RESPONSE_CLASS_IP_BLOCKED = 'ip_blocked';
export const RESPONSE_CLASS_UNEXPECTED = 'unexpected';
export const RESPONSE_CLASSES = [
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_VARIANT_REJECTED,
  RESPONSE_CLASS_RATE_LIMITED,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_OUTAGE,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_UNEXPECTED,
] as const;
export type response_class = (typeof RESPONSE_CLASSES)[number];

export const ERROR_MESSAGE_SEPARATOR = '\n';
export const GRAPHQL_DATA_MEMBER = 'data';

/* UNVERIFIED wording: AniList was not reachable while writing (architecture.md 17.3). Check against a live answer in P8d. */
export const AUTHENTICATION_MESSAGE_FRAGMENTS = ['invalid token'] as const;
export const IP_BLOCK_REQUIRED_FRAGMENTS = ['ip address', 'blocked'] as const;
export const VARIANT_REJECTION_MESSAGE_FRAGMENTS = ['cannot query field', 'unknown argument', 'unknown type'] as const;

/** Query variable names that more than one slice declares. */
export const MEDIA_IDS_VARIABLE_NAME = 'mediaIds';
export const PAGE_SIZE_VARIABLE_NAME = 'perPage';
