import {
  ANILIST_ENTITY_ID_FIELD,
  ANILIST_MEDIA_OBJECT_FIELD,
  ANILIST_PROGRESS_FIELD,
  ANILIST_PROGRESS_VOLUMES_FIELD,
  ANILIST_STATUS_FIELD,
  ANILIST_UPDATED_AT_FIELD,
} from '../../../kernel';

/** The names AniList uses for one chunk of the user list query (contracts/anilist/user_list.graphql). */
export const RAW_USER_LIST_FIELD = {
  collection: 'MediaListCollection',
  has_next_chunk: 'hasNextChunk',
  lists: 'lists',
  is_custom_list: 'isCustomList',
  entries: 'entries',
  user: 'user',
  updated_at: ANILIST_UPDATED_AT_FIELD,
} as const;

/** AniList name of the score the user gave one list entry; it is not the media own mean score. */
const RAW_LIST_ENTRY_SCORE_FIELD = 'score';

/** The names AniList uses for one entry of a list. */
export const RAW_LIST_ENTRY_FIELD = {
  media: ANILIST_MEDIA_OBJECT_FIELD,
  media_id: ANILIST_ENTITY_ID_FIELD,
  progress: ANILIST_PROGRESS_FIELD,
  progress_volumes: ANILIST_PROGRESS_VOLUMES_FIELD,
  score: RAW_LIST_ENTRY_SCORE_FIELD,
  status: ANILIST_STATUS_FIELD,
} as const;

/** The two answers of adapt_user_list_chunk. */
export const USER_LIST_CHUNK_ADAPTATION_KIND = { readable: 'chunk_readable', unreadable: 'chunk_unreadable' } as const;
