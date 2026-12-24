import * as valibot from 'valibot';
import { ANILIST_PAGE_FIELD } from './anilist_field_names';

/** The shape every paged AniList answer shares: the given entries inside Page. */
export function anilist_page_answer_schema<page_entries_type extends valibot.ObjectEntries>(page_entries: page_entries_type) {
  return valibot.object({ [ANILIST_PAGE_FIELD]: valibot.object(page_entries) });
}
