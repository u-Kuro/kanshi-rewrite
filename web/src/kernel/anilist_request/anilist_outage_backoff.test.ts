import { describe, expect, test } from 'vitest';
import { calculate_outage_backoff_milliseconds } from './anilist_outage_backoff';
import {
  OUTAGE_BACKOFF_CAP_MILLISECONDS,
  OUTAGE_BACKOFF_FIRST_MILLISECONDS,
  OUTAGE_BACKOFF_GROWTH_FACTOR,
} from './anilist_pipeline_constants';

const FIRST_RETRY_NUMBER = 1;
const SECOND_RETRY_NUMBER = 2;
const THIRD_RETRY_NUMBER = 3;
const LATE_RETRY_NUMBER = 50;

interface backoff_case {
  readonly title: string;
  readonly retry_number: number;
  readonly expected_milliseconds: number;
}

const BACKOFF_CASES: readonly backoff_case[] = [
  { title: 'the first retry waits the first backoff', retry_number: FIRST_RETRY_NUMBER, expected_milliseconds: OUTAGE_BACKOFF_FIRST_MILLISECONDS },
  { title: 'the second retry grows once', retry_number: SECOND_RETRY_NUMBER, expected_milliseconds: OUTAGE_BACKOFF_FIRST_MILLISECONDS * OUTAGE_BACKOFF_GROWTH_FACTOR },
  { title: 'the third retry grows twice', retry_number: THIRD_RETRY_NUMBER, expected_milliseconds: OUTAGE_BACKOFF_FIRST_MILLISECONDS * OUTAGE_BACKOFF_GROWTH_FACTOR ** SECOND_RETRY_NUMBER },
  { title: 'a very late retry stops at the cap', retry_number: LATE_RETRY_NUMBER, expected_milliseconds: OUTAGE_BACKOFF_CAP_MILLISECONDS },
];

describe('calculate_outage_backoff_milliseconds', () => {
  test.each(BACKOFF_CASES)('$title', ({ retry_number, expected_milliseconds }) => {
    expect(calculate_outage_backoff_milliseconds(retry_number)).toBe(expected_milliseconds);
  });
});
