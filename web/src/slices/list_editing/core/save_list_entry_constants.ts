import { ANILIST_PROGRESS_FIELD, ANILIST_PROGRESS_VOLUMES_FIELD, ANILIST_STATUS_FIELD, QUERY_VARIANT_LABEL_CURRENT, type accepted_variant_label_list, ANILIST_MEDIA_ID_FIELD } from '../../../kernel';

export const SAVE_LIST_ENTRY_VARIANT_LABELS: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT];

export const SAVE_LIST_ENTRY_REQUEST_KIND = 'save_list_entry_request';

/** The variable names of contracts/anilist/save_list_entry.graphql. */
export const SAVE_LIST_ENTRY_VARIABLE = {
  media_id: ANILIST_MEDIA_ID_FIELD,
  list_status: ANILIST_STATUS_FIELD,
  score: 'scoreRaw',
  progress: ANILIST_PROGRESS_FIELD,
  progress_volumes: ANILIST_PROGRESS_VOLUMES_FIELD,
} as const;

export const SAVED_LIST_ENTRY_ANSWER_FIELD = 'SaveMediaListEntry';

/** The four ways a save ends. Only `saved` changed anything on AniList for certain. */
export const SAVE_LIST_ENTRY_OUTCOME = {
  saved: 'list_entry_saved',
  sign_in_required: 'list_entry_needs_sign_in',
  rejected: 'list_entry_rejected',
  not_saved: 'list_entry_not_saved',
} as const;
