import { describe, expect, test } from 'vitest';
import { is_filter_condition_active } from './filter_condition_activity';
import {
  CONDITION_KIND_NUMBER,
  CONDITION_KIND_SET,
  CONDITION_KIND_SWITCH,
  CONDITION_KIND_TEXT,
  FILTER_CHOICE_ANY,
  SET_ACTION_INCLUDE,
  SWITCH_STATE_YES,
} from './filter_condition_constants';
import type { filter_condition, set_condition } from './filter_condition_schema';

const CHOSEN_VALUE = 'chosen fixture value';
const NEEDLE_TEXT = 'needle fixture';
const EMPTY_NEEDLE = '';

const OFF_SET_CONDITION: set_condition = { values: [], mode: FILTER_CHOICE_ANY, action: SET_ACTION_INCLUDE, condition_kind: CONDITION_KIND_SET };

interface activity_case {
  readonly case_label: string;
  readonly condition: filter_condition;
  readonly expected_active: boolean;
}

const ACTIVITY_CASES: readonly activity_case[] = [
  { case_label: 'a set without values is off', condition: OFF_SET_CONDITION, expected_active: false },
  { case_label: 'a set with a value is active', condition: { ...OFF_SET_CONDITION, values: [CHOSEN_VALUE] }, expected_active: true },
  { case_label: 'a switch on any is off', condition: { condition_kind: CONDITION_KIND_SWITCH, state: FILTER_CHOICE_ANY }, expected_active: false },
  { case_label: 'a switch on yes is active', condition: { condition_kind: CONDITION_KIND_SWITCH, state: SWITCH_STATE_YES }, expected_active: true },
  { case_label: 'a text without a needle is off', condition: { condition_kind: CONDITION_KIND_TEXT, needle: EMPTY_NEEDLE }, expected_active: false },
  { case_label: 'a text with a needle is active', condition: { condition_kind: CONDITION_KIND_TEXT, needle: NEEDLE_TEXT }, expected_active: true },
  { case_label: 'a number without a range is off', condition: { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: false }, expected_active: false },
];

describe('is_filter_condition_active', () => {
  test.each(ACTIVITY_CASES)('$case_label', ({ condition, expected_active }) => {
    expect(is_filter_condition_active(condition)).toBe(expected_active);
  });
});
