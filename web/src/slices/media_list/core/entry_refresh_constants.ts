import { MEDIA_IDS_VARIABLE_NAME, PAGE_SIZE_VARIABLE_NAME, QUERY_VARIANT_LABEL_CURRENT, QUERY_VARIANT_LABEL_PREVIOUS_NAMES } from '../../../kernel';

export const ENTRY_REFRESH_REQUEST_KIND = 'entry_refresh';
export const ENTRY_REFRESH_VARIANT_LABELS = [QUERY_VARIANT_LABEL_CURRENT, QUERY_VARIANT_LABEL_PREVIOUS_NAMES] as const;
export const ENTRY_REFRESH_QUERY_VARIABLE = { media_ids: MEDIA_IDS_VARIABLE_NAME, per_page: PAGE_SIZE_VARIABLE_NAME, is_signed_in: 'isSignedIn' } as const;
export const ENTRY_REFRESH_FETCH_KIND = { refreshed: 'refreshed', failed: 'entry_refresh_failed' } as const;
export const UNREADABLE_REFRESH_DETAIL = 'unreadable_page';
