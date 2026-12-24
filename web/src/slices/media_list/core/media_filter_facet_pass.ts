import {
  matches_number_condition,
  matches_set_condition,
  matches_switch_condition,
  matches_text_condition,
  type text_condition,
} from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { NUMBER_FACETS, SET_FACETS, SWITCH_FACETS } from './media_filter_facets';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_context } from './media_filter_context';
import type { media_filter_record } from './media_filter_record';

function read_title_texts(entry: media_entry_record): readonly string[] {
  const { romaji, english, native } = entry.title;
  return [romaji, english, native].filter((title_text): title_text is string => title_text !== null);
}

/** An empty needle passes every entry. Otherwise one of the three titles must contain it; an entry without any title only passes an empty needle. */
export function does_title_pass(condition: text_condition, entry: media_entry_record): boolean {
  const title_texts = read_title_texts(entry);
  return title_texts.length === 0 ? matches_text_condition(condition, null) : title_texts.some((title_text) => matches_text_condition(condition, title_text));
}

/** A subject passes when every facet condition passes it. The Shown List condition is not a facet: it reads the dislike values that this check produces for the dislike filters. A condition that is off passes every subject. */
export function does_subject_pass_facet_conditions(facet_filters: media_filter_record, subject: media_filter_subject, context: media_filter_context): boolean {
  return (
    does_title_pass(facet_filters.title, subject.entry) &&
    SET_FACETS.every((facet) => matches_set_condition(facet.condition_of(facet_filters), facet.values_of({ subject, filters: facet_filters, context }))) &&
    NUMBER_FACETS.every((facet) => matches_number_condition(facet.condition_of(facet_filters), facet.number_of(subject))) &&
    SWITCH_FACETS.every((facet) => matches_switch_condition(facet.condition_of(facet_filters), facet.flag_of(subject, context)))
  );
}
