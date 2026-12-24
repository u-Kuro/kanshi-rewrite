import { MEDIA_FIELD_NAMES } from '../../../kernel';
export const CATALOG_RECORDS_STORE_NAME = 'catalog_records';
export const CATALOG_DETAILS_STORE_NAME = 'catalog_details';
export const CATALOG_META_STORE_NAME = 'catalog_meta';
export const ACTIVE_GENERATION_META_KEY = 'active_generation';
export const SYNC_MARK_META_KEY = 'sync_mark';
export const RECHECK_POSITION_META_KEY = 'recheck_first_media_id';
export const GENERATION_FIELD_NAME = 'generation';
export const MEDIA_ID_FIELD_NAME = MEDIA_FIELD_NAMES.media_id;
export const NO_ACTIVE_GENERATION = 0;
export const GENERATION_STEP = 1;
export const MINIMUM_MEDIA_ID = 1;

/** Orders the entry records of a generation by when AniList last changed them. */
export const UPDATED_AT_INDEX_NAME = 'updated_at_index';
export const UPDATED_AT_KEY_PATH = 'value.updated_at';
export const NO_CATALOG_TO_UPDATE_MESSAGE = 'There is no readable catalog to update';
