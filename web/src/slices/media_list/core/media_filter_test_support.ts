import * as valibot from 'valibot';
import {
  CONDITION_KIND_NUMBER,
  CONDITION_KIND_SET,
  CONDITION_KIND_SWITCH,
  CONDITION_KIND_TEXT,
  NUMBER_RANGE_MODE_INSIDE,
  SET_ACTION_INCLUDE,
  SET_MODE_ALL,
  SWITCH_STATE_YES,
  type filter_condition,
  filter_condition_schema,
  matches_number_condition,
  matches_set_condition,
  matches_switch_condition,
  matches_text_condition,
} from '../../../kernel';
import { create_default_media_filters } from './media_filter_defaults';
import { media_filter_record_schema, type media_filter_field_name, type media_filter_record } from './media_filter_record';

type unknown_field_map = Record<string, unknown>;

const SAMPLE_ENTRY_VALUES: readonly string[] = ['fixture sample value'];
const SAMPLE_ENTRY_NUMBER = 3;
const SAMPLE_ENTRY_TEXT = 'fixture sample text';
const ACTIVE_RANGE_LOWER_EDGE = 1;
const ACTIVE_RANGE_UPPER_EDGE = 2;

// One active condition of each kind, to place in a facet of that kind.
export const ACTIVE_SET_CONDITION: media_filter_record['genres'] = {
  condition_kind: CONDITION_KIND_SET,
  action: SET_ACTION_INCLUDE,
  mode: SET_MODE_ALL,
  values: ['fixture value alpha', 'fixture value beta'],
};
export const ACTIVE_NUMBER_CONDITION: media_filter_record['episodes'] = {
  condition_kind: CONDITION_KIND_NUMBER,
  range: { lower_edge: ACTIVE_RANGE_LOWER_EDGE, upper_edge: ACTIVE_RANGE_UPPER_EDGE, mode: NUMBER_RANGE_MODE_INSIDE, is_exclusive: false },
  include_missing: true,
};
export const ACTIVE_SWITCH_CONDITION: media_filter_record['licensed'] = { condition_kind: CONDITION_KIND_SWITCH, state: SWITCH_STATE_YES };
export const ACTIVE_TEXT_CONDITION: media_filter_record['title'] = { condition_kind: CONDITION_KIND_TEXT, needle: 'fixture needle' };

export function is_media_filter_record_accepted(candidate_record: unknown): boolean {
  return valibot.safeParse(media_filter_record_schema, candidate_record).success;
}

export function round_trip_media_filters(filters: media_filter_record): media_filter_record {
  return valibot.parse(media_filter_record_schema, JSON.parse(JSON.stringify(filters)));
}

export function default_filters_with(replacements: Readonly<unknown_field_map>): unknown_field_map {
  return { ...create_default_media_filters(), ...replacements };
}

export function default_filters_without(left_out_field_name: media_filter_field_name): unknown_field_map {
  return Object.fromEntries(Object.entries(create_default_media_filters()).filter(([candidate_field_name]) => candidate_field_name !== left_out_field_name));
}

export function list_default_conditions(): filter_condition[] {
  return Object.values(create_default_media_filters()).filter((facet_value): facet_value is filter_condition =>
    valibot.is(filter_condition_schema, facet_value),
  );
}

/** A condition that is off must pass a missing value and a present value through the kernel matcher of its kind. */
export function does_condition_pass_samples(condition: filter_condition): boolean {
  switch (condition.condition_kind) {
    case CONDITION_KIND_SET:
      return matches_set_condition(condition, null) && matches_set_condition(condition, SAMPLE_ENTRY_VALUES);
    case CONDITION_KIND_NUMBER:
      return matches_number_condition(condition, null) && matches_number_condition(condition, SAMPLE_ENTRY_NUMBER);
    case CONDITION_KIND_SWITCH:
      return matches_switch_condition(condition, null) && matches_switch_condition(condition, true) && matches_switch_condition(condition, false);
    case CONDITION_KIND_TEXT:
      return matches_text_condition(condition, null) && matches_text_condition(condition, SAMPLE_ENTRY_TEXT);
  }
}
