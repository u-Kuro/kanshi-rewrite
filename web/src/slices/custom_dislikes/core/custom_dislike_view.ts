import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, FILTER_FIELD_LABEL_KEYS, FILTER_CHOICE_ANY, SET_ACTION_EXCLUDE, SET_MODE_ALL, SWITCH_STATE_YES, resolve_label, CONDITION_LABEL_KEYS, RANGE_MODE_LABEL_KEYS, is_number_span } from '../../../kernel';
import type { filter_condition, label_key, number_condition, number_range, set_condition } from '../../../kernel';
import { CUSTOM_DISLIKE_FIELD_NAMES } from './custom_dislike_fields';
import type { custom_dislike_field_name } from './custom_dislike_fields';
import type { custom_dislike_record } from './custom_dislike_record';
import { CUSTOM_DISLIKE_STRENGTH, CUSTOM_DISLIKE_STRENGTHS } from './custom_dislike_strengths';
import type { custom_dislike_strength } from './custom_dislike_strengths';

export interface custom_dislike_entry {
  readonly field_name: custom_dislike_field_name;
  readonly label: label_key;
  readonly condition_text: string;
}

export interface custom_dislike_group {
  readonly label: label_key;
  readonly entries: readonly custom_dislike_entry[];
}

export const FIELD_LABEL_KEYS: Readonly<Record<custom_dislike_field_name, label_key>> = FILTER_FIELD_LABEL_KEYS;

export const STRENGTH_LABEL_KEYS = {
  [CUSTOM_DISLIKE_STRENGTH.strong]: 'custom_dislike_strong_group',
  [CUSTOM_DISLIKE_STRENGTH.mild]: 'custom_dislike_mild_group',
} as const satisfies Readonly<Record<custom_dislike_strength, label_key>>;

const PART_SEPARATOR = ', ';

function describe_set(condition: set_condition): string {
  const values_text = condition.values.join(PART_SEPARATOR);
  if (condition.action === SET_ACTION_EXCLUDE) {
    return `${resolve_label(CONDITION_LABEL_KEYS.none_of)}: ${values_text}`;
  }
  return condition.mode === SET_MODE_ALL ? `${resolve_label(CONDITION_LABEL_KEYS.all_of)}: ${values_text}` : values_text;
}

function describe_range(range: number_range): string {
  const mode_text = resolve_label(RANGE_MODE_LABEL_KEYS[range.mode]);
  if (!is_number_span(range)) {
    return `${mode_text} ${String(range.edge)}`;
  }
  const edges_text = `${resolve_label(CONDITION_LABEL_KEYS.range_from)} ${String(range.lower_edge)} ${resolve_label(CONDITION_LABEL_KEYS.range_to)} ${String(range.upper_edge)}`;
  const exclusive_parts = range.is_exclusive ? [resolve_label(CONDITION_LABEL_KEYS.exclusive)] : [];
  return [edges_text, mode_text, ...exclusive_parts].join(PART_SEPARATOR);
}

function describe_number({ range, include_missing }: number_condition): string {
  if (range === null) {
    return '';
  }
  const missing_parts = include_missing ? [resolve_label(CONDITION_LABEL_KEYS.missing)] : [];
  return [describe_range(range), ...missing_parts].join(PART_SEPARATOR);
}

/** A dislike takes a set, a number range or a switch (CUSTOM_DISLIKE_FIELD_KINDS), never a text condition. */
function describe_condition(condition: filter_condition): string {
  // jscpd:ignore-start - different meaning: words a condition for the list
  if (condition.condition_kind === CONDITION_KIND_SET) {
    return describe_set(condition);
  }
  if (condition.condition_kind === CONDITION_KIND_NUMBER) {
    return describe_number(condition);
  }
  // jscpd:ignore-end
  if (condition.condition_kind === CONDITION_KIND_SWITCH && condition.state !== FILTER_CHOICE_ANY) {
    return resolve_label(condition.state === SWITCH_STATE_YES ? CONDITION_LABEL_KEYS.switch_yes : CONDITION_LABEL_KEYS.switch_no);
  }
  return '';
}

/** The stored dislikes as the screen lists them: strong before mild, each group in field order, an empty group left out. */
export function list_custom_dislike_groups(dislikes: readonly custom_dislike_record[]): readonly custom_dislike_group[] {
  return CUSTOM_DISLIKE_STRENGTHS.map((strength) => ({
    label: STRENGTH_LABEL_KEYS[strength],
    entries: CUSTOM_DISLIKE_FIELD_NAMES.flatMap((field_name) =>
      dislikes
        .filter((dislike) => dislike.field_name === field_name && dislike.strength === strength)
        .map((dislike) => ({ field_name, label: FIELD_LABEL_KEYS[field_name], condition_text: describe_condition(dislike.condition) })),
    ),
  })).filter((group) => group.entries.length > 0);
}
