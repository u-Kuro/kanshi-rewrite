import { expect, test } from 'vitest';
import { is_automatic_update_due } from './automatic_update';
import { AUTOMATIC_UPDATE_MINIMUM_AGE_MILLISECONDS as MINIMUM_AGE } from './update_run_constants';

const NOW = MINIMUM_AGE + MINIMUM_AGE;

test.each([
  { situation: 'never run', auto_update: true, last_completed_milliseconds: undefined, expected_due: true },
  { situation: 'switched off', auto_update: false, last_completed_milliseconds: undefined, expected_due: false },
  { situation: 'old enough', auto_update: true, last_completed_milliseconds: NOW - MINIMUM_AGE, expected_due: true },
  { situation: 'too recent', auto_update: true, last_completed_milliseconds: NOW - 1, expected_due: false },
  { situation: 'completed before the clock was set back', auto_update: true, last_completed_milliseconds: NOW + 1, expected_due: true },
])('an automatic run that was $situation', ({ auto_update, last_completed_milliseconds, expected_due }) => {
  expect(is_automatic_update_due({ auto_update, last_completed_milliseconds, current_milliseconds: NOW })).toBe(expected_due);
});
