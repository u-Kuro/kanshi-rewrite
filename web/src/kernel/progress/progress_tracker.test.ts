import { describe, expect, it } from 'vitest';
import { create_progress_tracker, format_progress_text, progress_report_schema } from '../index';
import type { progress_tracker } from '../index';
import * as valibot from 'valibot';
import { seconds_to_milliseconds } from './progress_test_support';

const CATALOG_MESSAGE = 'Loading catalog';
const TOTAL_UNITS = 120;
const FIRST_BATCH_UNITS = 30;
const FIRST_BATCH_CLOCK_SECONDS = 45;
const RATE_LIMIT_WAIT_SECONDS = 25;
const RATE_LIMIT_WAIT_MILLISECONDS = seconds_to_milliseconds(RATE_LIMIT_WAIT_SECONDS);
const MID_WAIT_CLOCK_SECONDS = 55;
const AFTER_WAIT_CLOCK_SECONDS = 70;
const SHORTER_WAIT_SECONDS = 10;
const LONGER_WAIT_SECONDS = 31;
const FRACTIONAL_UNITS = 1.5;
const NEGATIVE_COUNT = -1;
const NEGATIVE_TOTAL = -1;
const NEGATIVE_WAIT = -1;
const NEGATIVE_ESTIMATE = -1;
// 30 units in 45 s is 1.5 s per unit, so 90 units are left: 135 s.
const STEADY_ESTIMATE_MILLISECONDS = 135_000;
// Right after a 25 s wait starts, the whole wait is still ahead: 135 s + 25 s.
const ESTIMATE_WITH_WAIT_MILLISECONDS = 160_000;
// Ten seconds later 15 s of the wait are left and the pace is unchanged: 135 s + 15 s.
const ESTIMATE_MID_WAIT_MILLISECONDS = 150_000;
// A second wait of 31 s at 55 s ends at 86 s, so 31 s are still ahead: 135 s + 31 s.
const OVERLAPPING_ESTIMATE_MILLISECONDS = 166_000;

interface clocked_tracker {
  readonly tracker: progress_tracker;
  readonly move_clock_to_seconds: (seconds: number) => void;
}

interface scenario_setup {
  readonly total_units?: number | undefined;
  readonly clock_seconds: number;
  readonly completed_units: number;
}

type number_action = (tracker: progress_tracker, invalidValue: number) => void;

const STEADY_SETUP: scenario_setup = {
  total_units: TOTAL_UNITS,
  clock_seconds: FIRST_BATCH_CLOCK_SECONDS,
  completed_units: FIRST_BATCH_UNITS,
};
const NO_TOTAL_SETUP: scenario_setup = { ...STEADY_SETUP, total_units: undefined };

function create_scenario_tracker(setup: scenario_setup): clocked_tracker {
  let now_milliseconds = 0;
  const tracker = create_progress_tracker({ read_clock_milliseconds: () => now_milliseconds, total_units: setup.total_units });
  const move_clock_to_seconds = (seconds: number): void => {
    now_milliseconds = seconds_to_milliseconds(seconds);
  };
  move_clock_to_seconds(setup.clock_seconds);
  tracker.record_completed_units(setup.completed_units);
  return { tracker, move_clock_to_seconds };
}

function create_paused_tracker(): clocked_tracker {
  const clocked = create_scenario_tracker(STEADY_SETUP);
  clocked.tracker.record_rate_limit_wait(RATE_LIMIT_WAIT_MILLISECONDS);
  return clocked;
}

function expect_estimate(clocked: clocked_tracker, expected_milliseconds: number | null): void {
  expect(clocked.tracker.read_estimated_remaining_milliseconds()).toBe(expected_milliseconds);
}

function create_report_candidate(estimate: unknown): Record<string, unknown> {
  return { message: CATALOG_MESSAGE, estimated_remaining_milliseconds: estimate };
}

const record_completed: number_action = (tracker, invalid_value) => {
  tracker.record_completed_units(invalid_value);
};
const set_total: number_action = (tracker, invalid_value) => {
  tracker.set_total_units(invalid_value);
};
const record_wait: number_action = (tracker, invalid_value) => {
  tracker.record_rate_limit_wait(invalid_value);
};

const unknown_estimate_setups: [string, scenario_setup][] = [
  ['no total is known yet', NO_TOTAL_SETUP],
  ['no unit has completed yet', { ...STEADY_SETUP, completed_units: 0 }],
  ['units completed but no time has passed', { ...STEADY_SETUP, clock_seconds: 0 }],
];

const overlapping_wait_cases: [string, number, number][] = [
  ['a shorter wait inside the pause changes nothing', SHORTER_WAIT_SECONDS, ESTIMATE_MID_WAIT_MILLISECONDS],
  ['a longer wait extends the pause by its overhang only', LONGER_WAIT_SECONDS, OVERLAPPING_ESTIMATE_MILLISECONDS],
];

const invalid_argument_cases: [string, number_action, number[]][] = [
  ['completed units', record_completed, [NEGATIVE_COUNT, FRACTIONAL_UNITS]],
  ['the total', set_total, [NEGATIVE_TOTAL]],
  ['a rate-limit wait', record_wait, [NEGATIVE_WAIT, Number.NaN]],
];

const report_candidates: [string, unknown, boolean][] = [
  ['a null estimate is accepted', create_report_candidate(null), true],
  ['a negative estimate is rejected', create_report_candidate(NEGATIVE_ESTIMATE), false],
  ['an extra field is rejected', { ...create_report_candidate(0), percent: 1 }, false],
];

describe('progress tracker estimate', () => {
  it('estimates from the average pace of the units completed so far', () => {
    expect_estimate(create_scenario_tracker(STEADY_SETUP), STEADY_ESTIMATE_MILLISECONDS);
  });

  it.each(unknown_estimate_setups)('has no estimate when %s', (_, setup) => {
    expect_estimate(create_scenario_tracker(setup), null);
  });

  it('learns the total later and then estimates the same way', () => {
    const clocked = create_scenario_tracker(NO_TOTAL_SETUP);
    expect_estimate(clocked, null);
    clocked.tracker.set_total_units(TOTAL_UNITS);
    expect_estimate(clocked, STEADY_ESTIMATE_MILLISECONDS);
  });

  it('adds the pause still ahead and keeps pauses out of the pace', () => {
    const clocked = create_paused_tracker();
    expect_estimate(clocked, ESTIMATE_WITH_WAIT_MILLISECONDS);
    clocked.move_clock_to_seconds(MID_WAIT_CLOCK_SECONDS);
    expect_estimate(clocked, ESTIMATE_MID_WAIT_MILLISECONDS);
    clocked.move_clock_to_seconds(AFTER_WAIT_CLOCK_SECONDS);
    expect_estimate(clocked, STEADY_ESTIMATE_MILLISECONDS);
  });

  it.each(overlapping_wait_cases)('%s', (_, wait_seconds, expected_milliseconds) => {
    const clocked = create_paused_tracker();
    clocked.move_clock_to_seconds(MID_WAIT_CLOCK_SECONDS);
    clocked.tracker.record_rate_limit_wait(seconds_to_milliseconds(wait_seconds));
    expect_estimate(clocked, expected_milliseconds);
  });

  it('is zero when every unit is done, or only the pending pause when one is running', () => {
    const clocked = create_scenario_tracker({ ...STEADY_SETUP, completed_units: TOTAL_UNITS });
    expect_estimate(clocked, 0);
    clocked.tracker.record_rate_limit_wait(RATE_LIMIT_WAIT_MILLISECONDS);
    expect_estimate(clocked, RATE_LIMIT_WAIT_MILLISECONDS);
  });

  it.each(invalid_argument_cases)('refuses invalid numbers for %s', (_, action, invalid_values) => {
    const { tracker } = create_scenario_tracker(STEADY_SETUP);
    for (const invalid_value of invalid_values) {
      expect(() => {
        action(tracker, invalid_value);
      }).toThrow(RangeError);
    }
  });
});

describe('progress report', () => {
  it('carries the message and the estimate and formats as the status line', () => {
    const report = create_paused_tracker().tracker.create_report(CATALOG_MESSAGE);
    expect(report).toEqual({ message: CATALOG_MESSAGE, estimated_remaining_milliseconds: ESTIMATE_WITH_WAIT_MILLISECONDS });
    expect(format_progress_text(report)).toBe('Loading catalog: 2m 40s');
  });

  it('reports a null estimate when none exists and refuses an empty message', () => {
    const { tracker } = create_scenario_tracker(NO_TOTAL_SETUP);
    expect(tracker.create_report(CATALOG_MESSAGE).estimated_remaining_milliseconds).toBeNull();
    expect(() => tracker.create_report('')).toThrow(valibot.ValiError);
  });

  it.each(report_candidates)('validates at the boundary: %s', (_, candidate, should_be_accepted) => {
    expect(valibot.safeParse(progress_report_schema, candidate).success).toBe(should_be_accepted);
  });
});
