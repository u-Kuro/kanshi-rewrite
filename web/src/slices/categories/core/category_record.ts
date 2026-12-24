import * as valibot from 'valibot';
import {
  DEFAULT_HIDDEN_MEDIA_MODE,
  HIDDEN_MEDIA_MODES,
  media_filter_record_schema,
  media_sort_choice_schema,
  non_empty_string_schema,
  safe_integer_at_least,
} from '../../../kernel';
import { FIRST_CATEGORY_POSITION, MINIMUM_HIDDEN_MEDIA_ID } from './categories_storage_constants';

/** One category as stored: an explicit position (never a name trick) and its own hidden list of media ids. */
export const category_record_schema = valibot.strictObject({
  category_id: non_empty_string_schema,
  name: valibot.pipe(valibot.string(), valibot.trim(), valibot.nonEmpty()),
  position: safe_integer_at_least(FIRST_CATEGORY_POSITION),
  hidden_media_ids: valibot.array(safe_integer_at_least(MINIMUM_HIDDEN_MEDIA_ID)),
  // Optional with a default, so that records and backup files written before this field still read.
  hidden_media_mode: valibot.optional(valibot.picklist(HIDDEN_MEDIA_MODES), DEFAULT_HIDDEN_MEDIA_MODE),
  // Absent until the user chooses, so the defaults of the media list apply. A field added to either record later must be optional here too.
  media_filters: valibot.optional(media_filter_record_schema),
  sort_choice: valibot.optional(media_sort_choice_schema),
});

const DUPLICATE_CATEGORY_ID_MESSAGE = 'Category ids must be unique within one set of categories';

/** The whole stored set, as a backup holds it. The ids are keys outside the values, so a repeated id would silently overwrite another category. */
export const category_records_schema = valibot.pipe(
  valibot.array(category_record_schema),
  valibot.check(
    (candidate_records) => new Set(candidate_records.map((candidate_record) => candidate_record.category_id)).size === candidate_records.length,
    DUPLICATE_CATEGORY_ID_MESSAGE,
  ),
);

export type category_record = valibot.InferOutput<typeof category_record_schema>;
