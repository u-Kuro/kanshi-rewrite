import { UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import type { media_entry_record } from '../../catalog';

const ANILIST_SITE_URL = 'https://anilist.co';

/** The AniList page of one entry, built from its type and id and never from a stored url. AniList names the page after the lower case type. Null for a type AniList added later. */
export function build_anilist_page_url(media_type: media_entry_record['type'], media_id: number): string | null {
  return media_type === UNRECOGNIZED_ENUM_VALUE ? null : `${ANILIST_SITE_URL}/${media_type.toLowerCase()}/${String(media_id)}`;
}
