import type { media_entry_record } from '../../catalog';
import type { recommendation_entry_record } from '../../recommendations';
import type { user_list_entry_record } from '../../user_list';

/** The two facts that live in the details record. A caller loads them only while a condition on one of them is active; absent facts read as unknown (null). */
export interface media_detail_facts {
  readonly duration_minutes: number | null;
  readonly has_trailer: boolean;
}

/** The two numbers of a model result that filters and sorts read. */
export type media_model_scores = Pick<recommendation_entry_record, 'predicted_score' | 'adjusted_score'>;

/** One media as the filters see it: the hot record, the optional detail facts, the user's own list entry (null when the media is not on the list) and the model result (null without one). */
export interface media_filter_subject {
  readonly entry: media_entry_record;
  readonly detail_facts: media_detail_facts | null;
  readonly user_entry: user_list_entry_record | null;
  readonly scores: media_model_scores | null;
}

function model_score_reader(read_score: (scores: media_model_scores) => number): (subject: media_filter_subject) => number | null {
  return ({ scores }) => (scores === null ? null : read_score(scores));
}

export const predicted_score_of = model_score_reader((scores) => scores.predicted_score);
export const adjusted_score_of = model_score_reader((scores) => scores.adjusted_score);

export function index_subjects_by_media_id<indexed_subject extends media_filter_subject>(subjects: readonly indexed_subject[]): ReadonlyMap<number, indexed_subject> {
  return new Map(subjects.map((subject) => [subject.entry.media_id, subject]));
}
