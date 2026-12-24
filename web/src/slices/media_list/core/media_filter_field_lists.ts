import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, create_default_media_filters, type drafted_condition_kind } from '../../../kernel';
import type { media_filter_field_name, media_filter_record } from './media_filter_record';

/** The filter fields that hold a condition of one kind. */
export type media_filter_field_of_kind<condition_kind> = {
  [field_name in media_filter_field_name]: media_filter_record[field_name] extends { readonly condition_kind: condition_kind } ? field_name : never;
}[media_filter_field_name];

export type set_filter_field_name = media_filter_field_of_kind<typeof CONDITION_KIND_SET>;

/** The names of the fields of one condition kind, in the order of the default record. */
function list_filter_fields_of_kind<kind extends drafted_condition_kind>(condition_kind: kind): readonly media_filter_field_of_kind<kind>[] {
  const default_filters = create_default_media_filters();
  return (Object.keys(default_filters) as media_filter_field_name[]).filter((field_name): field_name is media_filter_field_of_kind<kind> => {
    const default_choice = default_filters[field_name];
    return typeof default_choice === 'object' && default_choice.condition_kind === condition_kind;
  });
}

export const SET_FILTER_FIELD_NAMES = list_filter_fields_of_kind(CONDITION_KIND_SET);
export const NUMBER_FILTER_FIELD_NAMES = list_filter_fields_of_kind(CONDITION_KIND_NUMBER);
export const SWITCH_FILTER_FIELD_NAMES = list_filter_fields_of_kind(CONDITION_KIND_SWITCH);

export type condition_filter_field_name = media_filter_field_of_kind<drafted_condition_kind>;
export const CONDITION_FILTER_FIELD_NAMES: readonly condition_filter_field_name[] = [...SET_FILTER_FIELD_NAMES, ...NUMBER_FILTER_FIELD_NAMES, ...SWITCH_FILTER_FIELD_NAMES];

export function is_set_filter_field(field_name: condition_filter_field_name): field_name is set_filter_field_name {
  return (SET_FILTER_FIELD_NAMES as readonly condition_filter_field_name[]).includes(field_name);
}

export function read_filter_field_kind(field_name: condition_filter_field_name): drafted_condition_kind {
  return create_default_media_filters()[field_name].condition_kind;
}
