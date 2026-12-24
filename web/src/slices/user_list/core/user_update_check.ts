import * as valibot from 'valibot';
import { RESPONSE_CLASS_DATA, type anilist_request_pipeline } from '../../../kernel';
import { USER_UPDATED_AT_QUERY } from './user_list_queries';
import { USER_UPDATED_AT_QUERY_VARIABLE } from './user_list_queries_constants';
import { user_list_state_input_schema } from './user_list_record';
import type { user_list_state_input } from './user_list_record';
import {
  RAW_USER_UPDATE_FIELD,
  UNREADABLE_UPDATE_ANSWER_DETAIL,
  USER_UPDATE_CHECK_KIND,
  USER_UPDATE_CHECK_REQUEST_KIND,
} from './user_update_check_constants';

type user_updated_at_seconds = user_list_state_input['user_updated_at'];
type update_check_request = Parameters<anilist_request_pipeline['send_request']>[0];

export interface user_update_check_options {
  readonly pipeline: anilist_request_pipeline;
  /** The AniList user name of the stored list, as the state record keeps it. */
  readonly user_name: string;
  /** User.updatedAt in seconds as the stored list state keeps it. */
  readonly stored_user_updated_at: user_updated_at_seconds;
}

/** AniList reports another updatedAt than the stored one: the list is fetched again and the state keeps the new value. */
export interface changed_user_update_check {
  readonly check_kind: typeof USER_UPDATE_CHECK_KIND.changed;
  readonly user_updated_at: user_updated_at_seconds;
}

export interface unchanged_user_update_check {
  readonly check_kind: typeof USER_UPDATE_CHECK_KIND.unchanged;
}

/** AniList answered with no User for the name. */
export interface missing_user_update_check {
  readonly check_kind: typeof USER_UPDATE_CHECK_KIND.user_missing;
}

/** The check could not be made. It stays silent: the caller keeps the stored list and asks again at its next trigger. */
export interface failed_user_update_check {
  readonly check_kind: typeof USER_UPDATE_CHECK_KIND.check_failed;
  /** The outcome kind of the failed request, or UNREADABLE_UPDATE_ANSWER_DETAIL. */
  readonly failure_detail: string;
}

export type user_update_check_result =
  | changed_user_update_check
  | unchanged_user_update_check
  | missing_user_update_check
  | failed_user_update_check;

const raw_update_schema = valibot.object({
  [RAW_USER_UPDATE_FIELD.user]: valibot.nullable(
    valibot.object({ [RAW_USER_UPDATE_FIELD.updated_at]: user_list_state_input_schema.entries.user_updated_at }),
  ),
});

function build_update_check_request(options: user_update_check_options): update_check_request {
  return {
    query_variables: { [USER_UPDATED_AT_QUERY_VARIABLE.user_name]: options.user_name },
    request_kind: USER_UPDATE_CHECK_REQUEST_KIND,
    variant_ladder: USER_UPDATED_AT_QUERY.variant_ladder,
    access_token: null,
    manifest_endpoint_url: null,
  };
}

function build_failed_check(failure_detail: string): failed_user_update_check {
  return { check_kind: USER_UPDATE_CHECK_KIND.check_failed, failure_detail };
}

function decide_update(answered_user_updated_at: user_updated_at_seconds, stored_user_updated_at: user_updated_at_seconds): user_update_check_result {
  if (answered_user_updated_at === stored_user_updated_at) {
    return { check_kind: USER_UPDATE_CHECK_KIND.unchanged };
  }
  return { check_kind: USER_UPDATE_CHECK_KIND.changed, user_updated_at: answered_user_updated_at };
}

/**
 * Asks AniList for User.updatedAt only and compares it with the stored value, so a whole list request is made only when it changed.
 * Nothing here throws and nothing is logged: every failure is a result the caller ignores (refresh_policy.md, user list row).
 */
export async function check_user_update(options: user_update_check_options): Promise<user_update_check_result> {
  const outcome = await options.pipeline.send_request(build_update_check_request(options));
  if (outcome.outcome_kind !== RESPONSE_CLASS_DATA) {
    return build_failed_check(outcome.outcome_kind);
  }
  const reading = valibot.safeParse(raw_update_schema, outcome.answered_data);
  if (!reading.success) {
    return build_failed_check(UNREADABLE_UPDATE_ANSWER_DETAIL);
  }
  const answered_user = reading.output[RAW_USER_UPDATE_FIELD.user];
  if (answered_user === null) {
    return { check_kind: USER_UPDATE_CHECK_KIND.user_missing };
  }
  return decide_update(answered_user[RAW_USER_UPDATE_FIELD.updated_at], options.stored_user_updated_at);
}
