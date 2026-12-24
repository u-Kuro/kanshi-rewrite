import { ANILIST_PERCENT_SCALE_MAXIMUM, MEDIA_FIELD_NAMES } from '../../../kernel';
export const USER_LIST_ENTRY_STORE_NAME = 'user_list_entry';
export const USER_LIST_ENTRY_KEY_PATH = MEDIA_FIELD_NAMES.media_id;
export const USER_LIST_STATE_STORE_NAME = 'user_list_state';
export const USER_LIST_STATE_KEY_PATH = 'state_key';
/** The state store holds one record, always under this key. */
export const USER_LIST_STATE_KEY = 'current_user';
export const USER_LIST_STORE_NAMES = [USER_LIST_ENTRY_STORE_NAME, USER_LIST_STATE_STORE_NAME] as const;
export const MINIMUM_USER_LIST_MEDIA_ID = 1;
/** AniList scores come in POINT_100 form; 0 means not scored. */
export const MAXIMUM_USER_SCORE = ANILIST_PERCENT_SCALE_MAXIMUM;
