import { read_query_document, type query_document } from '../../../kernel';
import user_list_document_text from '../../../../../contracts/anilist/user_list.graphql?raw';
import user_updated_at_document_text from '../../../../../contracts/anilist/user_updated_at.graphql?raw';
import { USER_LIST_VARIANT_LABELS } from './user_list_queries_constants';

/** One chunk of the user's ANIME or MANGA list with the score on the 100 point scale (refresh_policy.md, user list row). */
export const USER_LIST_QUERY: query_document = read_query_document(user_list_document_text, USER_LIST_VARIANT_LABELS);

/** The cheap check: only User.updatedAt, compared with the stored value before a whole list request. */
export const USER_UPDATED_AT_QUERY: query_document = read_query_document(
  user_updated_at_document_text,
  USER_LIST_VARIANT_LABELS,
);
