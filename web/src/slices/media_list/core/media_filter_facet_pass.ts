import {
  matches_number_condition,
  matches_set_condition,
  matches_switch_condition,
  matches_text_condition,
  type text_condition,
  FILTER_CHOICE_ANY,
  is_filter_condition_active,
  SET_ACTION_INCLUDE,
  type set_condition,
} from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { NUMBER_FACETS, SET_FACET_FIELD_NAMES, SET_FACET_VALUE_READERS, type set_facet_field_name, type set_facet_input, SWITCH_FACETS } from './media_filter_facets';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_context } from './media_filter_context';
import type { media_filter_record } from './media_filter_record';
import { NO_ITEMS } from '../../../kernel/filter_condition/filter_condition_constants';

function read_title_texts(entry: media_entry_record): readonly string[] {
  const { romaji, english, native } = entry.title;
  return [romaji, english, native].filter((title_text): title_text is string => title_text !== null);
}

/** An empty needle passes every entry. Otherwise one of the three titles must contain it; an entry without any title only passes an empty needle. */
export function does_title_pass(condition: text_condition, entry: media_entry_record): boolean {
  const title_texts = read_title_texts(entry);
  return title_texts.length === 0 ? matches_text_condition(condition, null) : title_texts.some((title_text) => matches_text_condition(condition, title_text));
}

/**
 * The set facets named by Match Any Filter pool their include values: one hit in any of them is enough.
 * Every other set facet, and an exclusion in a named one, must pass on its own.
 */
function does_subject_pass_set_facets(facet_filters: media_filter_record, facet_input: set_facet_input): boolean {
  const does_facet_pass = (field_name: set_facet_field_name, condition: set_condition) => matches_set_condition(condition, SET_FACET_VALUE_READERS[field_name](facet_input));
  const is_pooled = (field_name: set_facet_field_name) =>
    facet_filters.match_any_filter.values.includes(field_name) && facet_filters[field_name].action === SET_ACTION_INCLUDE && is_filter_condition_active(facet_filters[field_name]);
  const pooled_field_names = SET_FACET_FIELD_NAMES.filter(is_pooled);
  return (
    SET_FACET_FIELD_NAMES.every((field_name) => is_pooled(field_name) || does_facet_pass(field_name, facet_filters[field_name])) &&
    (pooled_field_names.length === NO_ITEMS || pooled_field_names.some((field_name) => does_facet_pass(field_name, { ...facet_filters[field_name], mode: FILTER_CHOICE_ANY })))
  );
}

/** A subject passes when every facet condition passes it. The Shown List condition is not a facet: it reads the dislike values that this check produces for the dislike filters. A condition that is off passes every subject.
 * `skips_other_type_numbers` lets a subject pass a number its media type cannot have. Only the media filters ask for it, so a choice made
 * for the other type hides nothing. A dislike marks what passes, so it needs a real number.
 */
export function does_subject_pass_facet_conditions(
  facet_filters: media_filter_record,
  subject: media_filter_subject,
  context: media_filter_context,
  skips_other_type_numbers: boolean,
): boolean {
  return (
    does_title_pass(facet_filters.title, subject.entry) &&
    does_subject_pass_set_facets(facet_filters, { subject, context }) &&
    NUMBER_FACETS.every(
      (facet) => (skips_other_type_numbers && facet.never_on === subject.entry.type) || matches_number_condition(facet.condition_of(facet_filters), facet.number_of(subject)),
    ) &&
    SWITCH_FACETS.every((facet) => matches_switch_condition(facet.condition_of(facet_filters), facet.flag_of(subject, context)))
  );
}
