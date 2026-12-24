import { ANILIST_UPDATED_AT_FIELD } from '../../../kernel';

/** Names the cheap User.updatedAt request, so the pipeline remembers its winning query text apart from the list chunk requests. */
export const USER_UPDATE_CHECK_REQUEST_KIND = 'user_update_check_request';

/** The names AniList uses in the answer of contracts/anilist/user_updated_at.graphql. */
export const RAW_USER_UPDATE_FIELD = { user: 'User', updated_at: ANILIST_UPDATED_AT_FIELD } as const;

/** The four answers of check_user_update. */
export const USER_UPDATE_CHECK_KIND = {
  changed: 'user_list_changed',
  unchanged: 'user_list_unchanged',
  user_missing: 'user_missing',
  check_failed: 'user_update_check_failed',
} as const;

/** The failure detail of an answer that is not shaped like the contract. */
export const UNREADABLE_UPDATE_ANSWER_DETAIL = 'unreadable_user_update_answer';
