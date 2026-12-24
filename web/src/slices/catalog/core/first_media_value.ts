import * as valibot from 'valibot';
import { media_id_schema } from './catalog_record';
import { non_negative_count_schema } from './media_entry_schema_helpers';
import { ANILIST_ID_FIELD, RAW_MEDIA_FIELD } from './media_object_adapter_constants';
import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { page_of_media_schema } from './media_raw_reading';

/** Reads one number of the first media in an answer. Returns null when the answer names no usable one. */
function first_media_number_reader(field_name: string, number_schema: valibot.GenericSchema<unknown, number>) {
  const answer_schema = page_of_media_schema(valibot.tuple([valibot.object({ [field_name]: number_schema })]));
  return (answered_data: unknown): number | null => {
    const parsed_answer = valibot.safeParse(answer_schema, answered_data);
    return parsed_answer.success ? (parsed_answer.output[RAW_PAGE_FIELD.page][RAW_PAGE_FIELD.media][0][field_name] ?? null) : null;
  };
}

/** For highest_media_id.graphql. */
export const read_highest_media_id = first_media_number_reader(ANILIST_ID_FIELD, media_id_schema);
/** For latest_change.graphql. */
export const read_latest_change_time = first_media_number_reader(RAW_MEDIA_FIELD.updated_at, non_negative_count_schema);
