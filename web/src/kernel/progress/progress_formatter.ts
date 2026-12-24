import {
  DURATION_PART_SEPARATOR,
  MESSAGE_DURATION_SEPARATOR,
  MINUTES_SUFFIX,
  SECONDS_PER_MINUTE,
  SECONDS_SUFFIX,
} from './progress_constants';
import { MILLISECONDS_PER_SECOND } from '../time/time_constants';
import type { progress_report } from './progress_report';
import { require_non_negative_number } from './progress_validation';

/** Whole seconds rounded up, minutes not capped at 59, never hours: 59s, 1m 0s, 100m 59s. */
export function format_remaining_duration(remaining_milliseconds: number): string {
  const checked_milliseconds = require_non_negative_number(remaining_milliseconds, 'remaining_milliseconds', false);
  const whole_seconds = Math.ceil(checked_milliseconds / MILLISECONDS_PER_SECOND);
  const whole_minutes = Math.floor(whole_seconds / SECONDS_PER_MINUTE);
  const seconds_part = `${String(whole_seconds % SECONDS_PER_MINUTE)}${SECONDS_SUFFIX}`;
  if (whole_minutes === 0) {
    return seconds_part;
  }
  return `${String(whole_minutes)}${MINUTES_SUFFIX}${DURATION_PART_SEPARATOR}${seconds_part}`;
}

/** The status line "{message}: 100m 59s"; with no estimate yet it is the message alone. */
export function format_progress_text(report: progress_report): string {
  if (report.estimated_remaining_milliseconds === null) {
    return report.message;
  }
  return `${report.message}${MESSAGE_DURATION_SEPARATOR}${format_remaining_duration(report.estimated_remaining_milliseconds)}`;
}
