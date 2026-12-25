import { index_by_media_id, type media_library } from '../core/media_library';
import { read_active_catalog_records } from '../../catalog';
import type { media_entry_details_record } from '../../catalog';
import { read_recommendations } from '../../recommendations';
import { read_user_list } from '../../user_list';
import type { media_filter_subject } from '../core/media_filter_subject';

function read_detail_facts(details: media_entry_details_record | undefined): media_filter_subject['detail_facts'] {
  return details === undefined ? null : { duration_minutes: details.duration, has_trailer: details.trailer !== null };
}

export async function load_media_library(database: IDBDatabase): Promise<media_library> {
  const [catalog, user_list, recommendations] = await Promise.all([
    read_active_catalog_records(database),
    read_user_list(database),
    read_recommendations(database),
  ]);
  const details_by_media_id = index_by_media_id(catalog.details);
  const scores_by_media_id = index_by_media_id(recommendations.entries);
  const user_entries_by_media_id = index_by_media_id(user_list.entries);
  return {
    subjects: catalog.entries.map((entry) => ({
      entry,
      detail_facts: read_detail_facts(details_by_media_id.get(entry.media_id)),
      user_entry: user_entries_by_media_id.get(entry.media_id) ?? null,
      scores: scores_by_media_id.get(entry.media_id) ?? null,
    })),
    details_by_media_id,
    rankings: recommendations.rankings,
  };
}
