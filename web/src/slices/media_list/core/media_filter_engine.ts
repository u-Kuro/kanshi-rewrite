import { is_filter_condition_active, matches_set_condition } from '../../../kernel';
import type { media_filter_context } from './media_filter_context';
import { does_subject_pass_facet_conditions } from './media_filter_facet_pass';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_record } from './media_filter_record';
import { list_shown_list_values, skip_unconfigured_exclusions } from './media_filter_shown_list';

/** A subject passes when every facet condition passes it and the Shown List condition passes the dislike values it carries. The dislike filters only run while the Shown List condition filters something. */
export function does_subject_pass_media_filters(filters: media_filter_record, subject: media_filter_subject, context: media_filter_context): boolean {
  if (!does_subject_pass_facet_conditions(filters, subject, context, true)) {
    return false;
  }
  const shown_list_condition = skip_unconfigured_exclusions(filters.shown_list, context);
  return !is_filter_condition_active(shown_list_condition) || matches_set_condition(shown_list_condition, list_shown_list_values(subject, context));
}

/** The subjects that pass, in their input order. */
export function filter_media_subjects(filters: media_filter_record, subjects: readonly media_filter_subject[], context: media_filter_context): readonly media_filter_subject[] {
  return subjects.filter((subject) => does_subject_pass_media_filters(filters, subject, context));
}
