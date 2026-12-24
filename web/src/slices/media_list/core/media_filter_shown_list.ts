import { SET_ACTION_EXCLUDE, type set_condition } from '../../../kernel';
import { SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED } from './media_filter_constants';
import type { media_filter_context } from './media_filter_context';
import { does_subject_pass_facet_conditions } from './media_filter_facet_pass';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_record } from './media_filter_record';

function is_subject_free_of_dislikes(dislike_filters: readonly media_filter_record[], subject: media_filter_subject, context: media_filter_context): boolean {
  return !dislike_filters.some((dislike_filter) => does_subject_pass_facet_conditions(dislike_filter, subject, context));
}

/** The Shown List values one subject carries (D139): Non-Custom-Disliked when no strong dislike marks it, Non-Custom-Semi-Disliked when no mild dislike does. */
export function list_shown_list_values(subject: media_filter_subject, context: media_filter_context): readonly string[] {
  return [
    ...(is_subject_free_of_dislikes(context.strong_dislike_filters, subject, context) ? [SHOWN_LIST_NON_CUSTOM_DISLIKED] : []),
    ...(is_subject_free_of_dislikes(context.mild_dislike_filters, subject, context) ? [SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED] : []),
  ];
}

/**
 * The old app skipped an exclude choice while no dislike of that kind existed (D146). With no strong dislike every title carries Non-Custom-Disliked,
 * so excluding it would hide the whole list. An include choice needs no guard: with no dislikes every title carries the value and passes.
 */
export function skip_unconfigured_exclusions(condition: set_condition, context: media_filter_context): set_condition {
  if (condition.action !== SET_ACTION_EXCLUDE) {
    return condition;
  }
  const unconfigured_values = [
    ...(context.strong_dislike_filters.length === 0 ? [SHOWN_LIST_NON_CUSTOM_DISLIKED] : []),
    ...(context.mild_dislike_filters.length === 0 ? [SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED] : []),
  ];
  return { ...condition, values: condition.values.filter((shown_list_value) => !unconfigured_values.includes(shown_list_value)) };
}
