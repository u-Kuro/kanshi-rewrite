import { ANILIST_EPISODE_FIELD } from '../../../kernel';
import { MEDIA_FIELD_NAMES } from '../../../kernel';

export const AIRING_STORE_NAME = 'airing_schedule';
export const AIRING_EPISODE_FIELD_NAME = ANILIST_EPISODE_FIELD;
/** One row per media and episode. */
export const AIRING_STORE_KEY_PATH: string[] = [MEDIA_FIELD_NAMES.media_id, AIRING_EPISODE_FIELD_NAME];
