import type { media_entry_record } from '../../catalog';
import type { user_list_entry_record } from '../../user_list';

/** The two facts that live in the details record. A caller loads them only while a condition on one of them is active; absent facts read as unknown (null). */
export interface media_detail_facts {
  readonly duration_minutes: number | null;
  readonly has_trailer: boolean;
}

/** One media as the filters see it: the hot record, the optional detail facts and the user's own list entry (null when the media is not on the list). */
export interface media_filter_subject {
  readonly entry: media_entry_record;
  readonly detail_facts: media_detail_facts | null;
  readonly user_entry: user_list_entry_record | null;
}

export function index_subjects_by_media_id<indexed_subject extends media_filter_subject>(subjects: readonly indexed_subject[]): ReadonlyMap<number, indexed_subject> {
  return new Map(subjects.map((subject) => [subject.entry.media_id, subject]));
}
