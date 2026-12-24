import * as valibot from 'valibot';
import { MEDIA_FIELD_NAMES, MEDIA_RELEASE_STATUS_VALUES, plain_object_schema } from '../../../kernel';
import { media_entry_record_schema } from './media_entry_record';
import { ANILIST_ID_FIELD, RAW_LIST_ENTRY_OF_MEDIA_FIELD, RAW_MEDIA_FIELD } from './media_object_adapter_constants';
import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { page_of_media_schema, parsed_or_fallback, read_enum_text, read_previous_aired_episode } from './media_raw_reading';

/** The fields of a stored entry that change after the catalog build (D72 rule 4). */
// jscpd:ignore-start - different meaning: the fields a refresh may change, not a list of model features
const refreshable_media_schema = valibot.pick(media_entry_record_schema, [
  MEDIA_FIELD_NAMES.media_id,
  MEDIA_FIELD_NAMES.release_status,
  MEDIA_FIELD_NAMES.episodes,
  MEDIA_FIELD_NAMES.previous_aired_episode,
  MEDIA_FIELD_NAMES.chapters,
  MEDIA_FIELD_NAMES.volumes,
  MEDIA_FIELD_NAMES.weighted_score,
  MEDIA_FIELD_NAMES.popularity,
]);
// jscpd:ignore-end
/** An answer from a query variant that does not ask for the last aired episode keeps the stored one. */
const media_refresh_patch_schema = valibot.strictObject({
  ...refreshable_media_schema.entries,
  previous_aired_episode: valibot.exactOptional(media_entry_record_schema.entries.previous_aired_episode),
});
export type media_refresh_patch = valibot.InferOutput<typeof media_refresh_patch_schema>;

export interface refreshed_media {
  readonly patch: media_refresh_patch;
  /** The user's list entry as AniList answered it: null when the media is not on the list, undefined when not asked for. */
  readonly raw_list_entry: unknown;
}

const refresh_page_schema = page_of_media_schema(valibot.array(plain_object_schema));
const record_entries = media_entry_record_schema.entries;

function read_refreshed_media(raw_media: valibot.InferOutput<typeof plain_object_schema>): refreshed_media[] {
  const patch_parsing = valibot.safeParse(media_refresh_patch_schema, {
    media_id: raw_media[ANILIST_ID_FIELD],
    release_status: read_enum_text(raw_media[RAW_MEDIA_FIELD.release_status], MEDIA_RELEASE_STATUS_VALUES, RAW_MEDIA_FIELD.release_status).text,
    episodes: parsed_or_fallback(record_entries.episodes, raw_media[RAW_MEDIA_FIELD.episodes], null),
    ...(RAW_MEDIA_FIELD.previous_aired_episode in raw_media && {
      previous_aired_episode: read_previous_aired_episode(raw_media[RAW_MEDIA_FIELD.previous_aired_episode]),
    }),
    chapters: parsed_or_fallback(record_entries.chapters, raw_media[RAW_MEDIA_FIELD.chapters], null),
    volumes: parsed_or_fallback(record_entries.volumes, raw_media[RAW_MEDIA_FIELD.volumes], null),
    weighted_score: parsed_or_fallback(record_entries.weighted_score, raw_media[RAW_MEDIA_FIELD.weighted_score], null),
    popularity: raw_media[RAW_MEDIA_FIELD.popularity],
  });
  return patch_parsing.success ? [{ patch: patch_parsing.output, raw_list_entry: raw_media[RAW_LIST_ENTRY_OF_MEDIA_FIELD] }] : [];
}

/** The media of one refresh answer, null when the answer is not a page. A media without a readable id or popularity is left as stored. */
export function read_media_refresh_page(answered_data: unknown): refreshed_media[] | null {
  const parsing = valibot.safeParse(refresh_page_schema, answered_data);
  return parsing.success ? parsing.output[RAW_PAGE_FIELD.page][RAW_PAGE_FIELD.media].flatMap(read_refreshed_media) : null;
}
