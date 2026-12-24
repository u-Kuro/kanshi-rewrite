import { MILLISECONDS_PER_MINUTE } from '../time/time_constants';

/** First guess before any answer: the degraded limit in the AniList docs (architecture.md 17.3). UNVERIFIED against a live answer; P8d measures it. */
export const INITIAL_REQUESTS_PER_MINUTE = 30;
/** The docs describe a 1 minute timeout after the limit is exceeded; used when a blocking answer has no usable header. */
export const FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS = MILLISECONDS_PER_MINUTE;
/** First guess: stops a wrong device clock from turning X-RateLimit-Reset into hours of waiting. Retry-After is never capped. */
export const MAXIMUM_RESET_WAIT_MILLISECONDS = 300_000;
export const NEVER_SENT_AT_MILLISECONDS = Number.NEGATIVE_INFINITY;

export const HEADER_RATE_LIMIT_LIMIT = 'X-RateLimit-Limit';
export const HEADER_RATE_LIMIT_REMAINING = 'X-RateLimit-Remaining';
export const HEADER_RATE_LIMIT_RESET = 'X-RateLimit-Reset';
export const HEADER_RETRY_AFTER = 'Retry-After';
export const NON_NEGATIVE_INTEGER_TEXT_PATTERN = /^\d+$/u;
