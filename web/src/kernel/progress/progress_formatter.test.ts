import { describe, expect, it } from 'vitest';
import { format_progress_text, format_remaining_duration } from '../index';
import { SECONDS_PER_MINUTE } from './progress_constants';
import { seconds_to_milliseconds } from './progress_test_support';

const UPDATING_MESSAGE = 'Updating catalog';
const MANY_MINUTES = 100;
const LAST_SECOND_OF_MINUTE = SECONDS_PER_MINUTE - 1;
const TWO_MINUTES_SECONDS = SECONDS_PER_MINUTE + SECONDS_PER_MINUTE;
const HUNDRED_MINUTES_MILLISECONDS = seconds_to_milliseconds(MANY_MINUTES * SECONDS_PER_MINUTE + LAST_SECOND_OF_MINUTE);

const duration_cases: [string, number, string][] = [
  ['zero', 0, '0s'],
  ['a fraction of a second rounds up', 1, '1s'],
  ['the last second of the first minute', seconds_to_milliseconds(LAST_SECOND_OF_MINUTE), '59s'],
  ['exactly one minute keeps its zero seconds', seconds_to_milliseconds(SECONDS_PER_MINUTE), '1m 0s'],
  ['rounding up crosses into the next minute', seconds_to_milliseconds(TWO_MINUTES_SECONDS - 1) + 1, '2m 0s'],
  ['minutes are not capped at 59 and there are no hours', HUNDRED_MINUTES_MILLISECONDS, '100m 59s'],
];

describe('format_remaining_duration', () => {
  it.each(duration_cases)('%s', (_, milliseconds, expected_text) => {
    expect(format_remaining_duration(milliseconds)).toBe(expected_text);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('refuses %s milliseconds', (invalid_milliseconds) => {
    expect(() => format_remaining_duration(invalid_milliseconds)).toThrow(RangeError);
  });
});

describe('format_progress_text', () => {
  it('appends the estimated time after the message', () => {
    const report = { message: UPDATING_MESSAGE, estimated_remaining_milliseconds: HUNDRED_MINUTES_MILLISECONDS };
    expect(format_progress_text(report)).toBe('Updating catalog: 100m 59s');
  });

  it('shows the message alone while no estimate exists', () => {
    expect(format_progress_text({ message: UPDATING_MESSAGE, estimated_remaining_milliseconds: null })).toBe(UPDATING_MESSAGE);
  });
});
