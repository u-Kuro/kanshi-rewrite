import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, FILTER_CHOICE_ANY, SET_ACTION_EXCLUDE, SET_ACTION_INCLUDE, SET_MODE_ALL } from '../filter_condition/filter_condition_constants';
import { type filter_condition, type set_condition, type switch_condition } from '../filter_condition/filter_condition_schema';
import { NUMBER_RANGE_MODE_INSIDE } from '../number_range/number_range_constants';
import { is_number_span, is_number_span_mode, type number_range } from '../number_range/number_range_schema';
import { CONDITION_LABEL_KEYS } from './condition_label_keys';

/** The three ways to read a set of values, each named by its label. */
export const SET_CHOICES = {
  [CONDITION_LABEL_KEYS.any_of]: { action: SET_ACTION_INCLUDE, mode: FILTER_CHOICE_ANY },
  [CONDITION_LABEL_KEYS.all_of]: { action: SET_ACTION_INCLUDE, mode: SET_MODE_ALL },
  [CONDITION_LABEL_KEYS.none_of]: { action: SET_ACTION_EXCLUDE, mode: FILTER_CHOICE_ANY },
} as const;

export type set_choice_label = keyof typeof SET_CHOICES;

export const SET_CHOICE_LABELS = Object.keys(SET_CHOICES) as set_choice_label[];

/** What the condition parts hold while a condition is being written. The number edges stay text until they are read. */
export interface condition_draft {
  readonly set_choice: set_choice_label;
  readonly values: readonly string[];
  readonly lower_text: string;
  readonly upper_text: string;
  readonly range_mode: number_range['mode'];
  readonly is_exclusive: boolean;
  /** The one edge of a comparison such as "greater than". */
  readonly edge_text: string;
  readonly include_missing: boolean;
  readonly switch_state: switch_condition['state'];
}

/** A condition with nothing chosen yet. */
export const EMPTY_CONDITION_DRAFT: condition_draft = {
  set_choice: CONDITION_LABEL_KEYS.any_of,
  values: [],
  lower_text: '',
  upper_text: '',
  range_mode: NUMBER_RANGE_MODE_INSIDE,
  is_exclusive: false,
  edge_text: '',
  include_missing: false,
  switch_state: FILTER_CHOICE_ANY,
};

export type drafted_condition_kind = typeof CONDITION_KIND_SET | typeof CONDITION_KIND_NUMBER | typeof CONDITION_KIND_SWITCH;

export type drafted_condition = Extract<filter_condition, { readonly condition_kind: drafted_condition_kind }>;

/** The label of the way a stored set condition reads its values. An exclude never uses its mode. */
function find_set_choice_label({ action, mode }: set_condition): set_choice_label {
  const matching_label = SET_CHOICE_LABELS.find((label) => SET_CHOICES[label].action === action && (action === SET_ACTION_EXCLUDE || SET_CHOICES[label].mode === mode));
  return matching_label ?? EMPTY_CONDITION_DRAFT.set_choice;
}

function read_range_draft(range: number_range): Partial<condition_draft> {
  if (is_number_span(range)) {
    return { range_mode: range.mode, lower_text: String(range.lower_edge), upper_text: String(range.upper_edge), is_exclusive: range.is_exclusive };
  }
  return { range_mode: range.mode, edge_text: String(range.edge) };
}

/** The draft that stands for a stored condition, so that an editor shows what is already chosen. The reverse of build_draft_condition. */
export function read_condition_draft(condition: drafted_condition): condition_draft {
  switch (condition.condition_kind) {
    case CONDITION_KIND_SET:
      return { ...EMPTY_CONDITION_DRAFT, set_choice: find_set_choice_label(condition), values: [...condition.values] };
    case CONDITION_KIND_NUMBER: {
      const { range, include_missing } = condition;
      const written_range = range === null ? {} : read_range_draft(range);
      return { ...EMPTY_CONDITION_DRAFT, ...written_range, include_missing };
    }
    case CONDITION_KIND_SWITCH:
      return { ...EMPTY_CONDITION_DRAFT, switch_state: condition.state };
  }
}

/** An empty box is no number, not zero. */
function parse_edge(edge_text: string): number {
  return edge_text.trim() === '' ? Number.NaN : Number(edge_text);
}

/** True while none of the boxes the chosen mode shows holds text. */
export function is_number_draft_blank({ range_mode, lower_text, upper_text, edge_text }: condition_draft): boolean {
  return (is_number_span_mode(range_mode) ? `${lower_text}${upper_text}` : edge_text).trim() === '';
}

function build_draft_range(draft: condition_draft): number_range {
  const { range_mode, is_exclusive } = draft;
  if (is_number_span_mode(range_mode)) {
    return { mode: range_mode, lower_edge: parse_edge(draft.lower_text), upper_edge: parse_edge(draft.upper_text), is_exclusive };
  }
  return { mode: range_mode, edge: parse_edge(draft.edge_text) };
}

/** The condition a draft stands for. It is not validated here: an unfinished range holds no numbers. */
export function build_draft_condition(condition_kind: drafted_condition_kind, draft: condition_draft): filter_condition {
  switch (condition_kind) {
    case CONDITION_KIND_SET:
      return { condition_kind, ...SET_CHOICES[draft.set_choice], values: [...draft.values] };
    case CONDITION_KIND_NUMBER:
      return {
        condition_kind,
        range: build_draft_range(draft),
        include_missing: draft.include_missing,
      };
    case CONDITION_KIND_SWITCH:
      return { condition_kind, state: draft.switch_state };
  }
}
