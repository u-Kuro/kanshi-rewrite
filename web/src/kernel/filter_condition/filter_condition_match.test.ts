import { describe, expect, test } from 'vitest';
import {
  matches_number_condition,
  matches_set_condition,
  matches_switch_condition,
  matches_text_condition,
} from './filter_condition_match';
import type { set_condition, number_condition, switch_condition, text_condition } from './filter_condition_schema';
import {
  EMPTY_EXCLUDE,
  EMPTY_INCLUDE,
  ENTRY_TEXT_MIXED_CASE,
  ENTRY_VALUES_ALPHA_AND_BETA,
  ENTRY_VALUES_ALPHA_ONLY,
  ENTRY_VALUES_GAMMA_ONLY,
  ENTRY_VALUES_NONE,
  EXCLUDE_ALL,
  EXCLUDE_ANY,
  INCLUDE_ALL,
  INCLUDE_ANY,
  INSIDE_CONDITION,
  INSIDE_KEEPING_MISSING,
  NO_RANGE_CONDITION,
  NUMBER_ABOVE_RANGE,
  NUMBER_AT_LOWER_EDGE,
  NUMBER_AT_UPPER_EDGE,
  NUMBER_BELOW_RANGE,
  NUMBER_INSIDE_RANGE,
  OUTSIDE_CONDITION,
  OUTSIDE_KEEPING_MISSING,
  SWITCH_ANY,
  SWITCH_NO,
  SWITCH_YES,
  TEXT_ABSENT,
  TEXT_EMPTY,
  TEXT_LOWER_CASE,
  TEXT_UPPER_CASE,
} from './filter_condition_test_support';

interface labeled_entry<fixture_entry_type> {
  readonly label: string;
  readonly entry: fixture_entry_type;
}

interface condition_family<condition_type, entry_type> {
  readonly matches: (condition: condition_type, entry: entry_type) => boolean;
  readonly entries: readonly labeled_entry<entry_type>[];
}

interface match_case {
  readonly label: string;
  readonly matched: boolean;
  readonly expected: boolean;
}

const LABEL_SEPARATOR = ' evaluated against ';

function all_labels<listed_entry_type>(entries: readonly labeled_entry<listed_entry_type>[]): string[] {
  return entries.map((fixture_entry) => fixture_entry.label);
}

/** One row per fixture entry: the real matcher result next to the hand-computed expectation (the entry passes when its label is listed). */
function build_match_cases<condition_type, entry_type>(
  family: condition_family<condition_type, entry_type>,
  condition_label: string,
  condition: condition_type,
  passing_labels: readonly string[],
): match_case[] {
  return family.entries.map((fixture_entry) => ({
    label: [condition_label, fixture_entry.label].join(LABEL_SEPARATOR),
    matched: family.matches(condition, fixture_entry.entry),
    expected: passing_labels.includes(fixture_entry.label),
  }));
}

const SET_ENTRY_LABEL_ALPHA_ONLY = 'set entry holding alpha only';
const SET_ENTRY_LABEL_ALPHA_AND_BETA = 'set entry holding alpha and beta';
const SET_ENTRY_LABEL_GAMMA_ONLY = 'set entry holding gamma only';
const SET_ENTRY_LABEL_NO_VALUES = 'set entry holding no values';
const SET_ENTRY_LABEL_NULL = 'set entry that is null';
const NUMBER_ENTRY_LABEL_NULL = 'number entry that is null';
const NUMBER_ENTRY_LABEL_NAN = 'number entry that is not a number';
const NUMBER_ENTRY_LABEL_BELOW = 'number entry below the range';
const NUMBER_ENTRY_LABEL_AT_LOWER = 'number entry on the lower edge';
const NUMBER_ENTRY_LABEL_INSIDE = 'number entry inside the range';
const NUMBER_ENTRY_LABEL_AT_UPPER = 'number entry on the upper edge';
const NUMBER_ENTRY_LABEL_ABOVE = 'number entry above the range';
const SWITCH_ENTRY_LABEL_NULL = 'switch entry that is null';
const SWITCH_ENTRY_LABEL_ON = 'switch entry that is on';
const SWITCH_ENTRY_LABEL_OFF = 'switch entry that is off';
const TEXT_ENTRY_LABEL_NULL = 'text entry that is null';
const TEXT_ENTRY_LABEL_MIXED_CASE = 'text entry in mixed letter case';

const SET_ENTRIES: readonly labeled_entry<readonly string[] | null>[] = [
  { label: SET_ENTRY_LABEL_ALPHA_ONLY, entry: ENTRY_VALUES_ALPHA_ONLY },
  { label: SET_ENTRY_LABEL_ALPHA_AND_BETA, entry: ENTRY_VALUES_ALPHA_AND_BETA },
  { label: SET_ENTRY_LABEL_GAMMA_ONLY, entry: ENTRY_VALUES_GAMMA_ONLY },
  { label: SET_ENTRY_LABEL_NO_VALUES, entry: ENTRY_VALUES_NONE },
  { label: SET_ENTRY_LABEL_NULL, entry: null },
];
const NUMBER_ENTRIES: readonly labeled_entry<number | null>[] = [
  { label: NUMBER_ENTRY_LABEL_NULL, entry: null },
  { label: NUMBER_ENTRY_LABEL_NAN, entry: Number.NaN },
  { label: NUMBER_ENTRY_LABEL_BELOW, entry: NUMBER_BELOW_RANGE },
  { label: NUMBER_ENTRY_LABEL_AT_LOWER, entry: NUMBER_AT_LOWER_EDGE },
  { label: NUMBER_ENTRY_LABEL_INSIDE, entry: NUMBER_INSIDE_RANGE },
  { label: NUMBER_ENTRY_LABEL_AT_UPPER, entry: NUMBER_AT_UPPER_EDGE },
  { label: NUMBER_ENTRY_LABEL_ABOVE, entry: NUMBER_ABOVE_RANGE },
];
/** An inclusive outside range matches its edges as well as everything beyond them. */
const NUMBER_ENTRIES_OUTSIDE_INCLUSIVE: readonly string[] = [NUMBER_ENTRY_LABEL_BELOW, NUMBER_ENTRY_LABEL_AT_LOWER, NUMBER_ENTRY_LABEL_AT_UPPER, NUMBER_ENTRY_LABEL_ABOVE];
const SWITCH_ENTRIES: readonly labeled_entry<boolean | null>[] = [
  { label: SWITCH_ENTRY_LABEL_NULL, entry: null },
  { label: SWITCH_ENTRY_LABEL_ON, entry: true },
  { label: SWITCH_ENTRY_LABEL_OFF, entry: false },
];
const TEXT_ENTRIES: readonly labeled_entry<string | null>[] = [
  { label: TEXT_ENTRY_LABEL_NULL, entry: null },
  { label: TEXT_ENTRY_LABEL_MIXED_CASE, entry: ENTRY_TEXT_MIXED_CASE },
];

const SET_FAMILY: condition_family<set_condition, readonly string[] | null> = {
  matches: matches_set_condition,
  entries: SET_ENTRIES,
};
const NUMBER_FAMILY: condition_family<number_condition, number | null> = {
  matches: matches_number_condition,
  entries: NUMBER_ENTRIES,
};
const SWITCH_FAMILY: condition_family<switch_condition, boolean | null> = {
  matches: matches_switch_condition,
  entries: SWITCH_ENTRIES,
};
const TEXT_FAMILY: condition_family<text_condition, string | null> = {
  matches: matches_text_condition,
  entries: TEXT_ENTRIES,
};

const EVERY_SET_ENTRY = all_labels(SET_ENTRIES);
const EVERY_NUMBER_ENTRY = all_labels(NUMBER_ENTRIES);
const EVERY_SWITCH_ENTRY = all_labels(SWITCH_ENTRIES);
const EVERY_TEXT_ENTRY = all_labels(TEXT_ENTRIES);
// An exclude passes whatever holds none of the chosen values, a null included; its mode is not used.
const SET_ENTRIES_PASSING_AN_EXCLUDE = [SET_ENTRY_LABEL_GAMMA_ONLY, SET_ENTRY_LABEL_NO_VALUES, SET_ENTRY_LABEL_NULL];

const MATCH_CASES: readonly match_case[] = [
  ...build_match_cases(SET_FAMILY, 'include any of alpha and beta', INCLUDE_ANY, [SET_ENTRY_LABEL_ALPHA_ONLY, SET_ENTRY_LABEL_ALPHA_AND_BETA]),
  ...build_match_cases(SET_FAMILY, 'include all of alpha and beta', INCLUDE_ALL, [SET_ENTRY_LABEL_ALPHA_AND_BETA]),
  ...build_match_cases(SET_FAMILY, 'exclude with mode any', EXCLUDE_ANY, SET_ENTRIES_PASSING_AN_EXCLUDE),
  ...build_match_cases(SET_FAMILY, 'exclude with mode all', EXCLUDE_ALL, SET_ENTRIES_PASSING_AN_EXCLUDE),
  ...build_match_cases(SET_FAMILY, 'include without chosen values', EMPTY_INCLUDE, EVERY_SET_ENTRY),
  ...build_match_cases(SET_FAMILY, 'exclude without chosen values', EMPTY_EXCLUDE, EVERY_SET_ENTRY),
  ...build_match_cases(NUMBER_FAMILY, 'inside range', INSIDE_CONDITION, [
    NUMBER_ENTRY_LABEL_AT_LOWER,
    NUMBER_ENTRY_LABEL_INSIDE,
    NUMBER_ENTRY_LABEL_AT_UPPER,
  ]),
  ...build_match_cases(NUMBER_FAMILY, 'outside range', OUTSIDE_CONDITION, NUMBER_ENTRIES_OUTSIDE_INCLUSIVE),
  ...build_match_cases(NUMBER_FAMILY, 'inside range keeping missing', INSIDE_KEEPING_MISSING, [
    NUMBER_ENTRY_LABEL_NULL,
    NUMBER_ENTRY_LABEL_AT_LOWER,
    NUMBER_ENTRY_LABEL_INSIDE,
    NUMBER_ENTRY_LABEL_AT_UPPER,
  ]),
  ...build_match_cases(NUMBER_FAMILY, 'outside range keeping missing', OUTSIDE_KEEPING_MISSING, [NUMBER_ENTRY_LABEL_NULL, ...NUMBER_ENTRIES_OUTSIDE_INCLUSIVE]),
  ...build_match_cases(NUMBER_FAMILY, 'number condition without a range', NO_RANGE_CONDITION, EVERY_NUMBER_ENTRY),
  ...build_match_cases(SWITCH_FAMILY, 'switch set to any', SWITCH_ANY, EVERY_SWITCH_ENTRY),
  ...build_match_cases(SWITCH_FAMILY, 'switch set to yes', SWITCH_YES, [SWITCH_ENTRY_LABEL_ON]),
  ...build_match_cases(SWITCH_FAMILY, 'switch set to no', SWITCH_NO, [SWITCH_ENTRY_LABEL_OFF]),
  ...build_match_cases(TEXT_FAMILY, 'lower case needle', TEXT_LOWER_CASE, [TEXT_ENTRY_LABEL_MIXED_CASE]),
  ...build_match_cases(TEXT_FAMILY, 'upper case needle', TEXT_UPPER_CASE, [TEXT_ENTRY_LABEL_MIXED_CASE]),
  ...build_match_cases(TEXT_FAMILY, 'needle that is absent', TEXT_ABSENT, []),
  ...build_match_cases(TEXT_FAMILY, 'empty needle', TEXT_EMPTY, EVERY_TEXT_ENTRY),
];

describe('filter condition matchers', () => {
  test.each(MATCH_CASES)('$label', (match_case_row) => {
    expect(match_case_row.matched).toBe(match_case_row.expected);
  });
});
