import type { affinity_ranking_record } from '../../recommendations';
import type { media_sort_scores } from './media_sort_values_reader';
import type { media_entry_details_record } from '../../catalog';
import type { media_filter_subject } from './media_filter_subject';
import type { refreshed_entries } from './entry_refresh_fetch';

/** Everything a media list shows, joined by media id. */
export interface media_library {
  readonly subjects: readonly media_filter_subject[];
  readonly details_by_media_id: ReadonlyMap<number, media_entry_details_record>;
  readonly scores_by_media_id: ReadonlyMap<number, media_sort_scores>;
  /** The ranked affinities of the last run; empty before one has ranked any. */
  readonly rankings: Readonly<affinity_ranking_record>;
}

export function index_by_media_id<record_shape extends { readonly media_id: number }>(records: readonly record_shape[]): ReadonlyMap<number, record_shape> {
  return new Map(records.map((record) => [record.media_id, record]));
}

/** The loaded library with one refresh answer laid over it (D72 rule 5): same subjects, same order, only their values change. */
export function apply_entry_refresh_to_library(library: media_library, refreshed: refreshed_entries): media_library {
  const patches_by_media_id = index_by_media_id(refreshed.patches);
  const list_entries_by_media_id = index_by_media_id(refreshed.list_entries);
  const unlisted_media_ids = new Set(refreshed.unlisted_media_ids);
  return {
    ...library,
    subjects: library.subjects.map((subject) => {
      const { media_id } = subject.entry;
      const patch = patches_by_media_id.get(media_id);
      if (patch === undefined) {
        return subject;
      }
      return {
        ...subject,
        entry: { ...subject.entry, ...patch },
        user_entry: unlisted_media_ids.has(media_id) ? null : (list_entries_by_media_id.get(media_id) ?? subject.user_entry),
      };
    }),
  };
}
