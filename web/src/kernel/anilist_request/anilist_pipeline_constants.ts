import { MILLISECONDS_PER_MINUTE } from '../time/time_constants';

/** First guesses, UNVERIFIED against a live outage: the first weekly runs show how long real outages last (architecture.md 17.3). */
export const OUTAGE_BACKOFF_FIRST_MILLISECONDS = 2000;
export const OUTAGE_BACKOFF_GROWTH_FACTOR = 2;
export const OUTAGE_BACKOFF_CAP_MILLISECONDS = MILLISECONDS_PER_MINUTE;
/** Retries after the first failed attempt: an outage sends one request at most this many plus one times. */
/** 2+4+8+16+32 = 62 s: a browser may get a 429 as a bare network error, so the retries must outlast that 60 s window. */
export const MAXIMUM_OUTAGE_RETRIES = 5;
/** A 429 waits inside the limiter; this number only stops a loop that never ends. */
export const MAXIMUM_RATE_LIMITED_RETRIES = 3;
export const NO_BACKOFF_MILLISECONDS = 0;
export const FIRST_VARIANT_INDEX = 0;

export const QUERY_VARIANT_LABEL_CURRENT = 'current_names';
export const QUERY_VARIANT_LABEL_PREVIOUS_NAMES = 'previous_names';
export const QUERY_VARIANT_LABEL_ESSENTIAL = 'essential';
export const QUERY_VARIANT_LABELS = [
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  QUERY_VARIANT_LABEL_ESSENTIAL,
] as const;
export type query_variant_label = (typeof QUERY_VARIANT_LABELS)[number];

export const OUTCOME_OUTAGE_RETRIES_EXHAUSTED = 'outage_retries_exhausted';
export const OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED = 'rate_limit_retries_exhausted';
export const OUTCOME_ALL_VARIANTS_REJECTED = 'all_variants_rejected';

export const TRANSPORT_FAILURE_MESSAGE = 'The request could not be sent.';
