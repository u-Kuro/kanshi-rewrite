import { describe, expect, test } from 'vitest';
import { NUMBER_RANGE_MODE_OUTSIDE } from '../number_range/number_range_constants';
import { EMPTY_CONDITION_DRAFT, build_draft_condition, read_condition_draft, type drafted_condition } from './condition_draft';
import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, SET_ACTION_EXCLUDE, SET_MODE_ALL, SWITCH_STATE_YES } from './filter_condition_constants';
import { create_off_number_condition, create_off_set_condition, create_off_switch_condition } from '../media_list_choices/media_filter_defaults';
import { CONDITION_LABEL_KEYS } from './condition_label_keys';

const CHOSEN_VALUES = ['Action', 'Drama'];
const STORED_CONDITIONS: readonly drafted_condition[] = [
  { ...create_off_set_condition(), values: CHOSEN_VALUES },
  { ...create_off_set_condition(), values: CHOSEN_VALUES, mode: SET_MODE_ALL },
  { ...create_off_set_condition(), values: CHOSEN_VALUES, action: SET_ACTION_EXCLUDE },
  { ...create_off_number_condition(), range: { lower_edge: 0, upper_edge: 12, mode: NUMBER_RANGE_MODE_OUTSIDE, is_exclusive: false }, include_missing: true },
  { ...create_off_switch_condition(), state: SWITCH_STATE_YES },
];

describe('the draft of a stored condition', () => {
  test.each(STORED_CONDITIONS)('builds the same $condition_kind condition again', (stored_condition) => {
    expect(build_draft_condition(stored_condition.condition_kind, read_condition_draft(stored_condition))).toStrictEqual(stored_condition);
  });

  test('reads an exclude by its action, whatever its mode', () => {
    const excluded = read_condition_draft({ condition_kind: CONDITION_KIND_SET, action: SET_ACTION_EXCLUDE, mode: SET_MODE_ALL, values: [] });
    expect(excluded.set_choice).toBe(CONDITION_LABEL_KEYS.none_of);
  });

  test('leaves both edges empty for a number condition without a range', () => {
    expect(read_condition_draft({ condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: false })).toStrictEqual(EMPTY_CONDITION_DRAFT);
  });
});
