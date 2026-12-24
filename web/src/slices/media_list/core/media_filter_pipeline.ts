import type { media_filter_context } from './media_filter_context';
import { does_subject_pass_media_filters } from './media_filter_engine';
import type { media_filter_subject } from './media_filter_subject';
import { does_subject_pass_hidden_media_view, type hidden_media_view } from './media_filter_hidden';
import type { media_filter_record } from './media_filter_record';

/** The media list pipeline (U15, D39): the subjects that the category's hidden view lets through and that every facet and Shown List filter passes, in their input order. The hidden view is one set lookup, so it runs first. */
export function select_media_list_subjects(
  active_filters: media_filter_record,
  category_hidden_view: hidden_media_view,
  candidate_subjects: readonly media_filter_subject[],
  clock_context: media_filter_context,
): readonly media_filter_subject[] {
  return candidate_subjects.filter(
    (candidate_subject) =>
      does_subject_pass_hidden_media_view(category_hidden_view, candidate_subject) && does_subject_pass_media_filters(active_filters, candidate_subject, clock_context),
  );
}
