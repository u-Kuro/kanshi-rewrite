import * as valibot from 'valibot';
import { finite_number_schema, non_empty_string_schema, safe_integer_at_least } from '../../../kernel';
import { ACCOUNT_RECORD_KEY } from './account_storage_constants';

/** The signed-in account. A shape change discards it and the user signs in again, so it needs no migration step. */
export const account_session_record_schema = valibot.strictObject({
  record_key: valibot.literal(ACCOUNT_RECORD_KEY.session),
  access_token: non_empty_string_schema,
  expires_at_milliseconds: valibot.nullable(finite_number_schema),
  user_id: safe_integer_at_least(1),
  user_name: non_empty_string_schema,
});

export const pending_sign_in_record_schema = valibot.strictObject({
  record_key: valibot.literal(ACCOUNT_RECORD_KEY.pending_sign_in),
  started_at_milliseconds: finite_number_schema,
});

export type account_session_record = Readonly<valibot.InferOutput<typeof account_session_record_schema>>;
