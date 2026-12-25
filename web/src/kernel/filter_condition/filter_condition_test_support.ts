import * as valibot from 'valibot';
import { NUMBER_RANGE_MODE_INSIDE, NUMBER_RANGE_MODE_OUTSIDE } from '../number_range/number_range_constants';
import type { number_span } from '../number_range/number_range_schema';
import {
  CONDITION_KIND_NUMBER,
  CONDITION_KIND_SET,
  CONDITION_KIND_SWITCH,
  CONDITION_KIND_TEXT,
  FILTER_CHOICE_ANY,
  SET_ACTION_EXCLUDE,
  SET_ACTION_INCLUDE,
  SET_MODE_ALL,
  SWITCH_STATE_NO,
  SWITCH_STATE_YES,
} from './filter_condition_constants';
import { filter_condition_schema, type number_condition, type set_condition, type switch_condition, type text_condition } from './filter_condition_schema';

export function is_filter_condition_accepted(candidate_condition: unknown): boolean {
  return valibot.safeParse(filter_condition_schema, candidate_condition).success;
}

// Sets: the chosen values are alpha and beta; gamma is never chosen.
const SET_VALUE_ALPHA = 'fixture set value alpha';
const SET_VALUE_BETA = 'fixture set value beta';
const SET_VALUE_GAMMA = 'fixture set value gamma';
const CHOSEN_SET_VALUES: readonly string[] = [SET_VALUE_ALPHA, SET_VALUE_BETA];
export const ENTRY_VALUES_ALPHA_ONLY: readonly string[] = [SET_VALUE_ALPHA];
export const ENTRY_VALUES_ALPHA_AND_BETA: readonly string[] = [SET_VALUE_ALPHA, SET_VALUE_BETA];
export const ENTRY_VALUES_GAMMA_ONLY: readonly string[] = [SET_VALUE_GAMMA];
export const ENTRY_VALUES_NONE: readonly string[] = [];

function build_set_condition(action: set_condition['action'], mode: set_condition['mode'], values: readonly string[]): set_condition {
  return { condition_kind: CONDITION_KIND_SET, action, mode, values: [...values] };
}

export const INCLUDE_ANY = build_set_condition(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, CHOSEN_SET_VALUES);
export const INCLUDE_ALL = build_set_condition(SET_ACTION_INCLUDE, SET_MODE_ALL, CHOSEN_SET_VALUES);
export const EXCLUDE_ANY = build_set_condition(SET_ACTION_EXCLUDE, FILTER_CHOICE_ANY, CHOSEN_SET_VALUES);
export const EXCLUDE_ALL = build_set_condition(SET_ACTION_EXCLUDE, SET_MODE_ALL, CHOSEN_SET_VALUES);
export const EMPTY_INCLUDE = build_set_condition(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, ENTRY_VALUES_NONE);
export const EMPTY_EXCLUDE = build_set_condition(SET_ACTION_EXCLUDE, SET_MODE_ALL, ENTRY_VALUES_NONE);

// Numbers: the range runs from 1031 to 1077 and both edges are inside the range.
export const RANGE_LOWER_EDGE = 1031;
export const RANGE_UPPER_EDGE = 1077;
export const NUMBER_BELOW_RANGE = 1030;
export const NUMBER_AT_LOWER_EDGE = RANGE_LOWER_EDGE;
export const NUMBER_INSIDE_RANGE = 1055;
export const NUMBER_AT_UPPER_EDGE = RANGE_UPPER_EDGE;
export const NUMBER_ABOVE_RANGE = 1078;

function build_number_condition(mode: number_span['mode'], include_missing: boolean): number_condition {
  return {
    condition_kind: CONDITION_KIND_NUMBER,
    range: { lower_edge: RANGE_LOWER_EDGE, upper_edge: RANGE_UPPER_EDGE, mode, is_exclusive: false },
    include_missing,
  };
}

export const INSIDE_CONDITION = build_number_condition(NUMBER_RANGE_MODE_INSIDE, false);
export const OUTSIDE_CONDITION = build_number_condition(NUMBER_RANGE_MODE_OUTSIDE, false);
export const INSIDE_KEEPING_MISSING = build_number_condition(NUMBER_RANGE_MODE_INSIDE, true);
export const OUTSIDE_KEEPING_MISSING = build_number_condition(NUMBER_RANGE_MODE_OUTSIDE, true);
export const NO_RANGE_CONDITION: number_condition = { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: false };

// Switches.
function build_switch_condition(state: switch_condition['state']): switch_condition {
  return { condition_kind: CONDITION_KIND_SWITCH, state };
}

export const SWITCH_ANY = build_switch_condition(FILTER_CHOICE_ANY);
export const SWITCH_YES = build_switch_condition(SWITCH_STATE_YES);
export const SWITCH_NO = build_switch_condition(SWITCH_STATE_NO);

// Text: the needle is searched without regard to letter case.
export const EMPTY_TEXT = '';
export const ENTRY_TEXT_MIXED_CASE = 'Fixture Harbor Title';
const NEEDLE_LOWER_CASE = 'harbor';
const NEEDLE_UPPER_CASE = 'HARBOR';
const NEEDLE_ABSENT = 'lighthouse';

function build_text_condition(needle: string): text_condition {
  return { condition_kind: CONDITION_KIND_TEXT, needle };
}

export const TEXT_LOWER_CASE = build_text_condition(NEEDLE_LOWER_CASE);
export const TEXT_UPPER_CASE = build_text_condition(NEEDLE_UPPER_CASE);
export const TEXT_ABSENT = build_text_condition(NEEDLE_ABSENT);
export const TEXT_EMPTY = build_text_condition(EMPTY_TEXT);
