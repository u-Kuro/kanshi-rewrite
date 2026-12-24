import * as valibot from 'valibot';
import { estimate_remaining_milliseconds } from './progress_estimate';
import type { progress_snapshot } from './progress_estimate';
import { require_non_negative_number } from './progress_validation';
import { progress_report_schema } from './progress_report';
import type { progress_report } from './progress_report';

export interface progress_tracker_options {
  readonly read_clock_milliseconds: () => number;
  readonly total_units?: number | undefined;
}

export interface progress_tracker {
  readonly set_total_units: (totalUnits: number) => void;
  readonly record_completed_units: (completedUnits: number) => void;
  readonly record_rate_limit_wait: (waitMilliseconds: number) => void;
  readonly read_estimated_remaining_milliseconds: () => number | null;
  readonly create_report: (message: string) => progress_report;
}

function require_total_units(candidate: number): number {
  return require_non_negative_number(candidate, 'total_units', true);
}

export function create_progress_tracker(options: progress_tracker_options): progress_tracker {
  const started_at_milliseconds = options.read_clock_milliseconds();
  let total_units: number | null = options.total_units === undefined ? null : require_total_units(options.total_units);
  let completed_units = 0;
  let paused_milliseconds_total = 0;
  let pause_ends_at_milliseconds = started_at_milliseconds;

  function read_snapshot(): progress_snapshot {
    return {
      now_milliseconds: options.read_clock_milliseconds(),
      started_at_milliseconds,
      total_units,
      completed_units,
      paused_milliseconds_total,
      pause_ends_at_milliseconds,
    };
  }

  function read_estimated_remaining_milliseconds(): number | null {
    return estimate_remaining_milliseconds(read_snapshot());
  }

  return {
    set_total_units(new_total_units: number): void {
      total_units = require_total_units(new_total_units);
    },
    record_completed_units(finished_units: number): void {
      completed_units += require_non_negative_number(finished_units, 'completed_units', true);
    },
    record_rate_limit_wait(wait_milliseconds: number): void {
      const checked_wait_milliseconds = require_non_negative_number(wait_milliseconds, 'wait_milliseconds', false);
      const now_milliseconds = options.read_clock_milliseconds();
      const new_pause_ends_at_milliseconds = now_milliseconds + checked_wait_milliseconds;
      const pause_starts_at_milliseconds = Math.max(now_milliseconds, pause_ends_at_milliseconds);
      paused_milliseconds_total += Math.max(0, new_pause_ends_at_milliseconds - pause_starts_at_milliseconds);
      pause_ends_at_milliseconds = Math.max(pause_ends_at_milliseconds, new_pause_ends_at_milliseconds);
    },
    read_estimated_remaining_milliseconds,
    create_report(message: string): progress_report {
      return valibot.parse(progress_report_schema, {
        message,
        estimated_remaining_milliseconds: read_estimated_remaining_milliseconds(),
      });
    },
  };
}
