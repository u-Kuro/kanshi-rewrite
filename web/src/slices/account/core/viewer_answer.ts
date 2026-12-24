import * as valibot from 'valibot';
import { account_session_record_schema, type account_session_record } from './account_record';
import { RAW_VIEWER_FIELD } from './viewer_query_constants';

const { user_id, user_name } = account_session_record_schema.entries;
const raw_viewer_schema = valibot.object({
  [RAW_VIEWER_FIELD.viewer]: valibot.object({ [RAW_VIEWER_FIELD.user_id]: user_id, [RAW_VIEWER_FIELD.user_name]: user_name }),
});

export type signed_in_viewer = Pick<account_session_record, 'user_id' | 'user_name'>;

/** The one place that knows the answer's shape. Undefined when the answer names no user. */
export function read_viewer_answer(answered_data: unknown): signed_in_viewer | undefined {
  const reading = valibot.safeParse(raw_viewer_schema, answered_data);
  if (!reading.success) {
    return undefined;
  }
  const answered_viewer = reading.output[RAW_VIEWER_FIELD.viewer];
  return { user_id: answered_viewer[RAW_VIEWER_FIELD.user_id], user_name: answered_viewer[RAW_VIEWER_FIELD.user_name] };
}
