import { MEDIA_TYPE_VARIABLE_NAME, QUERY_VARIANT_LABEL_CURRENT, type accepted_variant_label_list } from '../../../kernel';

/** Both user list documents hold one variant: no older field names exist to fall back to. */
export const USER_LIST_VARIANT_LABELS: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT];

/** The variable names the user list query declares; the chunk fetch fills them. */
export const USER_LIST_QUERY_VARIABLE = {
  user_name: 'userName',
  media_type: MEDIA_TYPE_VARIABLE_NAME,
  chunk: 'chunk',
  per_chunk: 'perChunk',
} as const;

/** The variable name the cheap User.updatedAt query declares. */
export const USER_UPDATED_AT_QUERY_VARIABLE = {
  user_name: USER_LIST_QUERY_VARIABLE.user_name,
} as const;
