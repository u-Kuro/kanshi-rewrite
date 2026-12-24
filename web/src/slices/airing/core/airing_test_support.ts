// Helpers shared by the airing tests. Nothing outside the tests imports this file.
import { ANILIST_ENTITY_ID_FIELD, ANILIST_HAS_NEXT_PAGE_FIELD, ANILIST_PAGE_FIELD, ANILIST_PAGE_INFO_FIELD } from '../../../kernel';
import { RAW_AIRING_FIELD } from './airing_page_adapter_constants';

/** A row as a test states it. An empty episode stands for an unreadable row. */
export interface scheduled_row {
  readonly schedule_id: number;
  readonly media_id: number;
  readonly episode: number | null;
  readonly airing_at_seconds: number;
}

function raw_row_of(row: scheduled_row) {
  return {
    [ANILIST_ENTITY_ID_FIELD]: row.schedule_id,
    [RAW_AIRING_FIELD.media_id]: row.media_id,
    [RAW_AIRING_FIELD.episode]: row.episode,
    [RAW_AIRING_FIELD.airing_at]: row.airing_at_seconds,
  };
}

/** An AniList answer that holds these rows. */
export function airing_answer_of(rows: readonly scheduled_row[], has_next_page = false) {
  return {
    [ANILIST_PAGE_FIELD]: {
      [ANILIST_PAGE_INFO_FIELD]: { [ANILIST_HAS_NEXT_PAGE_FIELD]: has_next_page },
      [RAW_AIRING_FIELD.schedules]: rows.map(raw_row_of),
    },
  };
}
