import { QUERY_VARIANT_LABEL_CURRENT, read_query_document, MEDIA_IDS_VARIABLE_NAME, PAGE_SIZE_VARIABLE_NAME } from '../../../kernel';
import type { query_document } from '../../../kernel';
import airing_schedules_document_text from '../../../../../contracts/anilist/airing_schedules.graphql?raw';

/** Upcoming episodes by time. It has no page argument, which AniList only accepts for a few pages; the fetch moves a time cursor. */
export const AIRING_SCHEDULES_QUERY: query_document = read_query_document(airing_schedules_document_text, [QUERY_VARIANT_LABEL_CURRENT]);

/** The variable names the query declares. */
export const AIRING_QUERY_VARIABLE = {
  media_ids: MEDIA_IDS_VARIABLE_NAME,
  airing_after: 'airingAtGreater',
  airing_before: 'airingAtLesser',
  excluded_schedule_ids: 'excludedIds',
  rows_per_request: PAGE_SIZE_VARIABLE_NAME,
} as const;
