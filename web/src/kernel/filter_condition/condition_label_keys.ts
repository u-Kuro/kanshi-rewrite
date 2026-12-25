import type { label_key_table } from '../labels/label_texts';

/** The wording of the condition parts, shared by every screen that writes or lists a condition. */
export const CONDITION_LABEL_KEYS = {
  range_from: 'range_from',
  range_to: 'range_to',
  missing: 'include_missing',
  exclusive: 'range_exclusive',
  switch_yes: 'switch_yes',
  switch_no: 'switch_no',
  any_of: 'condition_any_of',
  all_of: 'condition_all_of',
  none_of: 'condition_none_of',
} as const satisfies label_key_table;

export const RANGE_MODE_LABEL_KEYS = {
  inside: 'range_inside',
  outside: 'range_outside',
  greater_than: 'range_greater_than',
  less_than: 'range_less_than',
  greater_or_equal: 'range_greater_or_equal',
  less_or_equal: 'range_less_or_equal',
} as const satisfies label_key_table;
