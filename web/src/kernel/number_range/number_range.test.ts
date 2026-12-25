import {
  NUMBER_RANGE_MODE_GREATER_OR_EQUAL,
  NUMBER_RANGE_MODE_GREATER_THAN,
  NUMBER_RANGE_MODE_INSIDE,
  NUMBER_RANGE_MODE_LESS_OR_EQUAL,
  NUMBER_RANGE_MODE_LESS_THAN,
  NUMBER_RANGE_MODE_OUTSIDE,
} from './number_range_constants';
import { describe, expect, test } from 'vitest';
import { is_number_in_range } from './number_range_match';
import * as valibot from 'valibot';
import { number_range_schema } from './number_range_schema';
import type { number_range } from './number_range_schema';

const LOWER_EDGE = 10;
const UPPER_EDGE = 20;
const MIDDLE_OF_RANGE = 15;
const JUST_BELOW_LOWER_EDGE = 9;
const JUST_ABOVE_UPPER_EDGE = 21;
const FAR_BELOW_RANGE = -100;
const UNKNOWN_MODE = 'between';
const UNKNOWN_KEY_VALUE = 'beta';

const INSIDE_RANGE: number_range = { lower_edge: LOWER_EDGE, upper_edge: UPPER_EDGE, mode: NUMBER_RANGE_MODE_INSIDE, is_exclusive: false };
const OUTSIDE_RANGE: number_range = { ...INSIDE_RANGE, mode: NUMBER_RANGE_MODE_OUTSIDE };

function range_with(overrides: Readonly<Record<string, unknown>>): unknown {
  return { ...INSIDE_RANGE, ...overrides };
}

const MATCH_CASES = [
  { label: 'the lower edge', candidate_number: LOWER_EDGE, expected_inside: true, is_edge: true },
  { label: 'the upper edge', candidate_number: UPPER_EDGE, expected_inside: true, is_edge: true },
  { label: 'the middle', candidate_number: MIDDLE_OF_RANGE, expected_inside: true },
  { label: 'just below the lower edge', candidate_number: JUST_BELOW_LOWER_EDGE, expected_inside: false },
  { label: 'just above the upper edge', candidate_number: JUST_ABOVE_UPPER_EDGE, expected_inside: false },
  { label: 'far below the range', candidate_number: FAR_BELOW_RANGE, expected_inside: false },
  { label: 'infinity above the range', candidate_number: Number.POSITIVE_INFINITY, expected_inside: false },
];

const BOUND_CASES = [
  { mode: NUMBER_RANGE_MODE_GREATER_THAN, expected_below_at_above: [false, false, true] },
  { mode: NUMBER_RANGE_MODE_GREATER_OR_EQUAL, expected_below_at_above: [false, true, true] },
  { mode: NUMBER_RANGE_MODE_LESS_THAN, expected_below_at_above: [true, false, false] },
  { mode: NUMBER_RANGE_MODE_LESS_OR_EQUAL, expected_below_at_above: [true, true, false] },
];

const INVALID_RANGES = [
  { label: 'a bound mode with two edges', range: range_with({ mode: NUMBER_RANGE_MODE_LESS_THAN }) },
  { label: 'a lower edge above the upper edge', range: range_with({ lower_edge: UPPER_EDGE, upper_edge: LOWER_EDGE }) },
  { label: 'an unknown mode', range: range_with({ mode: UNKNOWN_MODE }) },
  { label: 'a missing mode', range: range_with({ mode: undefined }) },
  { label: 'a NaN lower edge', range: range_with({ lower_edge: Number.NaN }) },
  { label: 'an infinite upper edge', range: range_with({ upper_edge: Number.POSITIVE_INFINITY }) },
  { label: 'an unknown key', range: range_with({ channel: UNKNOWN_KEY_VALUE }) },
];

describe('is_number_in_range', () => {
  test.each(MATCH_CASES)('inside mode: $label', ({ candidate_number, expected_inside }) => {
    expect(is_number_in_range(INSIDE_RANGE, candidate_number)).toBe(expected_inside);
  });

  test.each(MATCH_CASES)('outside mode is the complement apart from the edges: $label', ({ expected_inside, candidate_number, is_edge = false }) => {
    expect(is_number_in_range(OUTSIDE_RANGE, candidate_number)).toBe(is_edge || !expected_inside);
  });

  test.each([INSIDE_RANGE, OUTSIDE_RANGE])('an exclusive $mode range matches neither edge', (inclusive_range) => {
    const exclusive_range = valibot.parse(number_range_schema, { ...inclusive_range, is_exclusive: true });
    expect([LOWER_EDGE, UPPER_EDGE].map((candidate_number) => is_number_in_range(exclusive_range, candidate_number))).toEqual([false, false]);
  });

  test.each(BOUND_CASES)('$mode compares against its one edge', ({ mode, expected_below_at_above }) => {
    const bound = valibot.parse(number_range_schema, { mode, edge: LOWER_EDGE });
    expect([JUST_BELOW_LOWER_EDGE, LOWER_EDGE, MIDDLE_OF_RANGE].map((candidate_number) => is_number_in_range(bound, candidate_number))).toEqual(expected_below_at_above);
  });

  test('a range with equal edges matches exactly that number', () => {
    const single_number_range = valibot.parse(number_range_schema, range_with({ upper_edge: LOWER_EDGE }));
    expect(is_number_in_range(single_number_range, LOWER_EDGE)).toBe(true);
    expect(is_number_in_range(single_number_range, JUST_ABOVE_UPPER_EDGE)).toBe(false);
  });

  test('NaN matches neither mode', () => {
    const results = [INSIDE_RANGE, OUTSIDE_RANGE].map((number_range) => is_number_in_range(number_range, Number.NaN));
    expect(results).toEqual([false, false]);
  });
});

describe('number_range_schema', () => {
  test.each([NUMBER_RANGE_MODE_INSIDE, NUMBER_RANGE_MODE_OUTSIDE])('accepts the mode %s', (mode) => {
    expect(valibot.safeParse(number_range_schema, range_with({ mode })).success).toBe(true);
  });

  test.each(INVALID_RANGES)('rejects $label', ({ range }) => {
    expect(valibot.is(number_range_schema, range)).toBe(false);
  });
});
