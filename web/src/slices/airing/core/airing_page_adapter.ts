import * as valibot from 'valibot';
import { ANILIST_ENTITY_ID_FIELD, ANILIST_HAS_NEXT_PAGE_FIELD, ANILIST_PAGE_FIELD, ANILIST_PAGE_INFO_FIELD, unknown_list_schema, anilist_page_answer_schema } from '../../../kernel';
import { RAW_AIRING_FIELD } from './airing_page_adapter_constants';
import { airing_schedule_record_schema } from './airing_schedule_record';
import type { airing_schedule_record } from './airing_schedule_record';

export interface airing_page {
  readonly schedule_records: readonly airing_schedule_record[];
  /** Rows the answer held, readable or not, because a full page means there may be more. */
  readonly raw_row_count: number;
  readonly has_next_page: boolean;
}

const raw_answer_schema = anilist_page_answer_schema({
  [ANILIST_PAGE_INFO_FIELD]: valibot.object({ [ANILIST_HAS_NEXT_PAGE_FIELD]: valibot.boolean() }),
  [RAW_AIRING_FIELD.schedules]: unknown_list_schema,
});

const raw_row_schema = valibot.object({
  [ANILIST_ENTITY_ID_FIELD]: valibot.number(),
  [RAW_AIRING_FIELD.media_id]: valibot.number(),
  [RAW_AIRING_FIELD.episode]: valibot.number(),
  [RAW_AIRING_FIELD.airing_at]: valibot.number(),
});

function read_schedule_record(raw_row: unknown): airing_schedule_record[] {
  const row_parsing = valibot.safeParse(raw_row_schema, raw_row);
  if (!row_parsing.success) {
    return [];
  }
  const raw_fields = row_parsing.output;
  const record_parsing = valibot.safeParse(airing_schedule_record_schema, {
    schedule_id: raw_fields[ANILIST_ENTITY_ID_FIELD],
    media_id: raw_fields[RAW_AIRING_FIELD.media_id],
    episode: raw_fields[RAW_AIRING_FIELD.episode],
    airing_at_seconds: raw_fields[RAW_AIRING_FIELD.airing_at],
  });
  return record_parsing.success ? [record_parsing.output] : [];
}

/** Null when the answer is not a page of schedules at all; a single unreadable row is only left out. */
export function adapt_airing_page(answered_data: unknown): airing_page | null {
  const answer_parsing = valibot.safeParse(raw_answer_schema, answered_data);
  if (!answer_parsing.success) {
    return null;
  }
  const raw_page = answer_parsing.output[ANILIST_PAGE_FIELD];
  const raw_rows = raw_page[RAW_AIRING_FIELD.schedules];
  return {
    schedule_records: raw_rows.flatMap(read_schedule_record),
    raw_row_count: raw_rows.length,
    has_next_page: raw_page[ANILIST_PAGE_INFO_FIELD][ANILIST_HAS_NEXT_PAGE_FIELD],
  };
}
