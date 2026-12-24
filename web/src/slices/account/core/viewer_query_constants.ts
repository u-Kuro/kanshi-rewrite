import { ANILIST_ENTITY_ID_FIELD, ANILIST_NAME_FIELD, QUERY_VARIANT_LABEL_CURRENT } from '../../../kernel';
import type { accepted_variant_label_list } from '../../../kernel';

export const VIEWER_VARIANT_LABELS: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT];

export const VIEWER_REQUEST_KIND = 'viewer_request';

/** The names AniList uses in the answer of contracts/anilist/viewer.graphql. */
export const RAW_VIEWER_FIELD = { viewer: 'Viewer', user_id: ANILIST_ENTITY_ID_FIELD, user_name: ANILIST_NAME_FIELD } as const;
