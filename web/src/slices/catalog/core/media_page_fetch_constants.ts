import { MEDIA_TYPE_VARIABLE_NAME, MEDIA_IDS_VARIABLE_NAME, PAGE_SIZE_VARIABLE_NAME } from '../../../kernel';
import type { media_page_report } from './media_page_adapter';

/** Names the request kind, so the pipeline remembers the winning query variant for the rest of the run (architecture 17.2). */
export const MEDIA_PAGE_REQUEST_KIND = 'media_page_request';
export const HIGHEST_MEDIA_ID_REQUEST_KIND = 'highest_media_id_request';
export const LATEST_CHANGE_REQUEST_KIND = 'latest_change_request';

/** The variable names of contracts/anilist/media_page.graphql. */
export const MEDIA_PAGE_QUERY_VARIABLE = { per_page: PAGE_SIZE_VARIABLE_NAME, media_type: MEDIA_TYPE_VARIABLE_NAME, media_ids: MEDIA_IDS_VARIABLE_NAME, excluded_media_ids: 'excludedMediaIds', sort: 'sort' } as const;
export const MEDIA_SORT = { by_id: 'ID', latest_change_first: 'UPDATED_AT_DESC' } as const;


export const LOWEST_MEDIA_ID = 1;

/**
 * No request sends the page argument: AniList limits how far it reaches. Every request reads the first page, and the next one
 * either moves an id cursor (id_in) or excludes what was already received (id_not_in).
 */
export const MEDIA_ID_WINDOW_SIZE = 1000;
/** A change walk that would have to exclude more ids than this rebuilds the catalog instead. */
export const MAXIMUM_CHANGE_WALK_MEDIA_COUNT = 5000;

export const MEDIA_PAGE_FETCH_KIND = { complete: 'complete', failed: 'failed', rebuild_needed: 'rebuild_needed' } as const;

export const MEDIA_PAGE_FAILURE_KIND = { request_failed: 'request_failed', page_unusable: 'page_unusable' } as const;

export const EMPTY_MEDIA_PAGE_REPORT: media_page_report = {
  null_entry_count: 0,
  invalid_entry_count: 0,
  first_invalid_media_ids: [],
  unrecognized_value_counts: [],
};
