import { CONDITION_KIND_TEXT, type text_condition } from '../../../kernel';
import { does_title_pass } from './media_filter_facet_pass';
import type { media_filter_subject } from './media_filter_subject';

/** The subjects with a title that contains the searched text, in their given order. It matches as the title filter does. */
export function search_media_subjects(subjects: readonly media_filter_subject[], searched_text: string): readonly media_filter_subject[] {
  const title_condition: text_condition = { condition_kind: CONDITION_KIND_TEXT, needle: searched_text };
  return subjects.filter((subject) => does_title_pass(title_condition, subject.entry));
}
