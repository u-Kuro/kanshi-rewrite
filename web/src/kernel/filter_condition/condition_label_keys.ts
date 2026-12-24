import type { label_key_table } from '../labels/label_texts';

/** The wording of the condition parts, shared by every screen that writes or lists a condition. */
export const CONDITION_LABEL_KEYS = {
  range_from: 'range_from',
  range_to: 'range_to',
  inside: 'range_inside',
  outside: 'range_outside',
  missing: 'include_missing',
  switch_yes: 'switch_yes',
  switch_no: 'switch_no',
  any_of: 'condition_any_of',
  all_of: 'condition_all_of',
  none_of: 'condition_none_of',
} as const satisfies label_key_table;
