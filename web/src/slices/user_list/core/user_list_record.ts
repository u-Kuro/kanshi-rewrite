import * as valibot from 'valibot';
import { non_empty_string_schema, safe_integer_at_least } from '../../../kernel';
import { USER_LIST_STATUS_VALUES } from './user_list_statuses';
import { MAXIMUM_USER_SCORE, MINIMUM_USER_LIST_MEDIA_ID, USER_LIST_STATE_KEY } from './user_list_storage_constants';

const DUPLICATE_LIST_MEDIA_ID_MESSAGE = 'The user list holds one media id twice';

const list_media_id_schema = safe_integer_at_least(MINIMUM_USER_LIST_MEDIA_ID);
const list_score_schema = valibot.pipe(safe_integer_at_least(0), valibot.maxValue(MAXIMUM_USER_SCORE));

/** One entry of the signed-in user's list. The media id is also the key, so a media has at most one entry. */
export const user_list_entry_record_schema = valibot.strictObject({
  media_id: list_media_id_schema,
  list_status: valibot.picklist(USER_LIST_STATUS_VALUES),
  score: list_score_schema,
  progress: safe_integer_at_least(0),
  progress_volumes: safe_integer_at_least(0),
});
export type user_list_entry_record = valibot.InferOutput<typeof user_list_entry_record_schema>;

function has_unique_media_ids(entry_records: user_list_entry_record[]): boolean {
  return new Set(entry_records.map((entry_record) => entry_record.media_id)).size === entry_records.length;
}

export const user_list_entry_records_schema = valibot.pipe(
  valibot.array(user_list_entry_record_schema),
  valibot.check(has_unique_media_ids, DUPLICATE_LIST_MEDIA_ID_MESSAGE),
);

const user_list_state_fields = {
  username: non_empty_string_schema,
  user_updated_at: safe_integer_at_least(0),
};

/** What a caller hands over: the user name and the cheap User.updatedAt value (seconds) the list was fetched at. */
export const user_list_state_input_schema = valibot.strictObject(user_list_state_fields);
export type user_list_state_input = valibot.InferOutput<typeof user_list_state_input_schema>;

/** The single state record as stored: the input plus its fixed key. */
export const user_list_state_record_schema = valibot.strictObject({
  state_key: valibot.literal(USER_LIST_STATE_KEY),
  ...user_list_state_fields,
});
export type user_list_state_record = valibot.InferOutput<typeof user_list_state_record_schema>;
