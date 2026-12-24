import type { media_filter_subject } from './media_filter_subject';
import { compare_media_sort_values, type media_sort_choice } from './media_sort_compare';
import { read_media_sort_values, type media_sort_scores } from './media_sort_values_reader';

/** The subjects in the order of one sort choice, as a new list. The numbers of a subject are read once, not at every comparison. */
export function sort_media_subjects(
  subjects: readonly media_filter_subject[],
  sort_choice: media_sort_choice,
  scores_by_media_id: ReadonlyMap<number, media_sort_scores>,
): readonly media_filter_subject[] {
  return subjects
    .map((subject) => ({ subject, sort_values: read_media_sort_values(subject, scores_by_media_id.get(subject.entry.media_id) ?? null) }))
    .sort((first_row, second_row) => compare_media_sort_values(sort_choice, first_row.sort_values, second_row.sort_values))
    .map((sorted_row) => sorted_row.subject);
}
