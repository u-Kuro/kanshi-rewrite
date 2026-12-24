import { describe, expect, it } from 'vitest';
import { contiguous_log_count_jenks_breaks } from './jenks_breaks';
import { JENKS_DEFAULT_TARGET, JENKS_NOT_FINITE_MESSAGE, JENKS_TARGET_MESSAGE } from './jenks_breaks_constants';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable code (old lines 919-1177) in node on the same inputs. */
interface golden_breaks_case {
  readonly name: string;
  readonly values: string;
  readonly target: number;
  readonly breaks: string;
}

const GOLDEN_CASES: readonly golden_breaks_case[] = [
  {
    name: 'every value occurs once so no frequency differs',
    values: '3 5 8 13 21',
    target: 0.98,
    breaks: '',
  },
  {
    name: 'rare values between common ones',
    values: '1 1 1 1 1 1 1 1 2 3 4 4 4 4 4 4 4 4 5 6 7 7 7 7 7 7 7 7',
    target: 0.98,
    breaks: '1.5',
  },
  {
    name: 'three frequency groups',
    values: '1 1 1 1 1 1 1 1 1 1 2 2 2 2 2 3 4 5 5 5 5 5 6 7 7 7 7 7 7 7 7 7 7 8 9 10',
    target: 0.98,
    breaks: '2.5',
  },
  {
    name: 'a lower target merges the groups',
    values: '1 1 1 1 1 1 1 1 1 1 1 1 2 2 2 2 2 2 3 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 6 7 8 8 8',
    target: 0.5,
    breaks: '5.5',
  },
  {
    name: 'a full target splits every count apart',
    values: '1 2 2 3 3 3 3 4 4 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5',
    target: 1,
    breaks: '2.5 4.5',
  },
  {
    name: 'a gap too wide for subtraction uses the halves',
    values: '-1.7e308 -1.7e308 -1.7e308 -1.7e308 1.7e308',
    target: 0.98,
    breaks: '0',
  },
  {
    name: 'a midpoint that rounds up to the right float stays below it',
    values: '1 1.0000000000000002 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 3 3 3 3 3 3 3 3',
    target: 0.98,
    breaks: '1.0000000000000002',
  },
];

describe('contiguous_log_count_jenks_breaks', () => {
  it.each(GOLDEN_CASES)('matches the old breaks: $name', (old_breaks_case) => {
    const new_breaks = contiguous_log_count_jenks_breaks(parse_numbers(old_breaks_case.values), old_breaks_case.target);
    expect(Array.from(new_breaks)).toEqual(parse_numbers(old_breaks_case.breaks));
  });

  it('uses the default target when none is given', () => {
    const sample_values = parse_numbers('2 2 2 5 5 9 9 9 9 12 14 14');
    expect(contiguous_log_count_jenks_breaks(sample_values)).toEqual(contiguous_log_count_jenks_breaks(sample_values, JENKS_DEFAULT_TARGET));
  });

  it.each(parse_numbers('0 1.5 NaN'))('rejects the target %s', (bad_target) => {
    expect(() => contiguous_log_count_jenks_breaks(parse_numbers('1 2 2'), bad_target)).toThrow(JENKS_TARGET_MESSAGE);
  });

  it('rejects infinite values', () => {
    expect(() => contiguous_log_count_jenks_breaks(parse_numbers('1 2 Infinity'))).toThrow(JENKS_NOT_FINITE_MESSAGE);
  });
});
