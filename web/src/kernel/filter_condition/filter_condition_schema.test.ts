import { describe, expect, test } from 'vitest';
import { NUMBER_RANGE_MODE_INSIDE } from '../number_range/number_range_constants';
import { CONDITION_KIND_NUMBER } from './filter_condition_constants';
import {
  EMPTY_INCLUDE,
  EMPTY_TEXT,
  INCLUDE_ANY,
  INSIDE_CONDITION,
  NO_RANGE_CONDITION,
  RANGE_LOWER_EDGE,
  RANGE_UPPER_EDGE,
  SWITCH_YES,
  TEXT_LOWER_CASE,
  is_filter_condition_accepted,
} from './filter_condition_test_support';

interface schema_case {
  readonly label: string;
  readonly input: unknown;
  readonly accepted: boolean;
}

const UNKNOWN_KIND_NAME = 'fixture unknown condition kind';
const UNKNOWN_ACTION_NAME = 'fixture unknown set action';
const UNKNOWN_STATE_NAME = 'fixture unknown switch state';
const NEEDLE_THAT_IS_A_NUMBER = 4242;

const SCHEMA_CASES: readonly schema_case[] = [
  { label: 'set condition with an include action is accepted', input: INCLUDE_ANY, accepted: true },
  { label: 'set condition without chosen values is accepted', input: EMPTY_INCLUDE, accepted: true },
  { label: 'number condition with an inside range is accepted', input: INSIDE_CONDITION, accepted: true },
  { label: 'number condition without a range is accepted', input: NO_RANGE_CONDITION, accepted: true },
  { label: 'switch condition set to yes is accepted', input: SWITCH_YES, accepted: true },
  { label: 'text condition with a needle is accepted', input: TEXT_LOWER_CASE, accepted: true },
  { label: 'unknown condition kind is rejected', input: { ...SWITCH_YES, condition_kind: UNKNOWN_KIND_NAME }, accepted: false },
  { label: 'unknown set action is rejected', input: { ...INCLUDE_ANY, action: UNKNOWN_ACTION_NAME }, accepted: false },
  { label: 'empty chosen value is rejected', input: { ...INCLUDE_ANY, values: [EMPTY_TEXT] }, accepted: false },
  { label: 'extra property is rejected', input: { ...SWITCH_YES, surplus_property: true }, accepted: false },
  { label: 'unknown switch state is rejected', input: { ...SWITCH_YES, state: UNKNOWN_STATE_NAME }, accepted: false },
  {
    label: 'number condition without include_missing is rejected',
    input: { condition_kind: CONDITION_KIND_NUMBER, range: null },
    accepted: false,
  },
  {
    label: 'number condition with an inverted range is rejected',
    input: {
      ...INSIDE_CONDITION,
      range: { lower_edge: RANGE_UPPER_EDGE, upper_edge: RANGE_LOWER_EDGE, mode: NUMBER_RANGE_MODE_INSIDE, is_exclusive: false },
    },
    accepted: false,
  },
  { label: 'text needle that is a number is rejected', input: { ...TEXT_LOWER_CASE, needle: NEEDLE_THAT_IS_A_NUMBER }, accepted: false },
];

describe('filter condition schema', () => {
  test.each(SCHEMA_CASES)('$label', (schema_case_row) => {
    expect(is_filter_condition_accepted(schema_case_row.input)).toBe(schema_case_row.accepted);
  });
});
