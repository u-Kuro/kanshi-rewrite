import { MEDIA_FIELD_NAMES } from '../../../kernel';
export const RECOMMENDATION_ENTRY_STORE_NAME = 'recommendation_entry';
export const RECOMMENDATION_ENTRY_KEY_PATH = MEDIA_FIELD_NAMES.media_id;
export const RECOMMENDATION_SUMMARY_STORE_NAME = 'recommendation_summary';
export const RECOMMENDATION_SUMMARY_KEY_PATH = 'summary_key';
export const AFFINITY_RANKING_STORE_NAME = 'affinity_ranking';
export const AFFINITY_RANKING_KEY_PATH = 'group_name';
export const TITLE_ITEMS_STORE_NAME = 'title_items';
export const TITLE_ITEMS_KEY_PATH = MEDIA_FIELD_NAMES.media_id;
/** The summary store holds one record, always under this key. */
export const RECOMMENDATION_SUMMARY_KEY = 'current_summary';
export const RECOMMENDATION_STORE_NAMES = [RECOMMENDATION_ENTRY_STORE_NAME, RECOMMENDATION_SUMMARY_STORE_NAME, AFFINITY_RANKING_STORE_NAME, TITLE_ITEMS_STORE_NAME] as const;
export const MINIMUM_RECOMMENDATION_MEDIA_ID = 1;
