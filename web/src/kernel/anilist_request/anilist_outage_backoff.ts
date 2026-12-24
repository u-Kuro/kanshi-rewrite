import {
  OUTAGE_BACKOFF_CAP_MILLISECONDS,
  OUTAGE_BACKOFF_FIRST_MILLISECONDS,
  OUTAGE_BACKOFF_GROWTH_FACTOR,
} from './anilist_pipeline_constants';

/** Wait before outage retry number retryNumber (1 for the first retry): it doubles each time and stops at the cap. */
export function calculate_outage_backoff_milliseconds(retry_number: number): number {
  const grown_milliseconds = OUTAGE_BACKOFF_FIRST_MILLISECONDS * OUTAGE_BACKOFF_GROWTH_FACTOR ** (retry_number - 1);
  return Math.min(grown_milliseconds, OUTAGE_BACKOFF_CAP_MILLISECONDS);
}
