import { ANILIST_HAS_NEXT_PAGE_FIELD, ANILIST_PAGE_FIELD, ANILIST_PAGE_INFO_FIELD } from '../../../kernel';
import { WHOLE_MEDIA_OBJECT_FIELD } from './media_object_adapter_constants';

/** The names AniList uses for the page of the media page query (contracts/anilist/media_page.graphql). */
export const RAW_PAGE_FIELD = {
  page: ANILIST_PAGE_FIELD,
  page_info: ANILIST_PAGE_INFO_FIELD,
  has_next_page: ANILIST_HAS_NEXT_PAGE_FIELD,
  media: WHOLE_MEDIA_OBJECT_FIELD,
} as const;

/** The two answers of adapt_media_page. */
export const MEDIA_PAGE_ADAPTATION_KIND = { usable: 'usable', unusable: 'unusable' } as const;

/** How many ids of skipped media the page report names (architecture 17.6, T8). */
export const FIRST_SKIPPED_MEDIA_ID_LIMIT = 3;
