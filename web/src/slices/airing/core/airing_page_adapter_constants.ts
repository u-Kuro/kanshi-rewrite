import { ANILIST_MEDIA_ID_FIELD } from '../../../kernel';
import { AIRING_EPISODE_FIELD_NAME } from './airing_storage_constants';

/** The names AniList uses in the answer of contracts/anilist/airing_schedules.graphql. */
export const RAW_AIRING_FIELD = {
  schedules: 'airingSchedules',
  media_id: ANILIST_MEDIA_ID_FIELD,
  episode: AIRING_EPISODE_FIELD_NAME,
  airing_at: 'airingAt',
} as const;
