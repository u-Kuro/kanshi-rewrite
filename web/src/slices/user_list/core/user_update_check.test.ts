import { describe, it, expect, vi } from 'vitest';
import { answered_of, failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { USER_UPDATED_AT_QUERY_VARIABLE } from './user_list_queries_constants';
import { check_user_update } from './user_update_check';
import {
  USER_UPDATE_CHECK_KIND,
  USER_UPDATE_CHECK_REQUEST_KIND,
  RAW_USER_UPDATE_FIELD,
  UNREADABLE_UPDATE_ANSWER_DETAIL,
} from './user_update_check_constants';
import { OUTCOME_OUTAGE_RETRIES_EXHAUSTED, type anilist_request_pipeline } from '../../../kernel';

const CHECKED_USER_NAME = 'update_check_reader';
const STORED_UPDATED_AT = 1700000100;
const NEWER_UPDATED_AT = 1700000200;

function raw_user_answer_of(raw_updated_at: unknown): unknown {
  return { [RAW_USER_UPDATE_FIELD.user]: { [RAW_USER_UPDATE_FIELD.updated_at]: raw_updated_at } };
}

function check_with_pipeline(pipeline: anilist_request_pipeline) {
  return check_user_update({ pipeline, user_name: CHECKED_USER_NAME, stored_user_updated_at: STORED_UPDATED_AT });
}

const UNREADABLE_ANSWER_RESULT = {
  check_kind: USER_UPDATE_CHECK_KIND.check_failed,
  failure_detail: UNREADABLE_UPDATE_ANSWER_DETAIL,
} as const;

const CHECK_CASES = [
  {
    label: 'another updatedAt as changed, with the new value',
    outcome: answered_of(raw_user_answer_of(NEWER_UPDATED_AT)),
    expected_result: { check_kind: USER_UPDATE_CHECK_KIND.changed, user_updated_at: NEWER_UPDATED_AT },
  },
  {
    label: 'the stored updatedAt as unchanged',
    outcome: answered_of(raw_user_answer_of(STORED_UPDATED_AT)),
    expected_result: { check_kind: USER_UPDATE_CHECK_KIND.unchanged },
  },
  {
    label: 'a null User as a missing user',
    outcome: answered_of({ [RAW_USER_UPDATE_FIELD.user]: null }),
    expected_result: { check_kind: USER_UPDATE_CHECK_KIND.user_missing },
  },
  {
    label: 'an outage as a failed check with the outcome kind',
    outcome: failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED),
    expected_result: { check_kind: USER_UPDATE_CHECK_KIND.check_failed, failure_detail: OUTCOME_OUTAGE_RETRIES_EXHAUSTED },
  },
  {
    label: 'an answer without the User field as a failed check',
    outcome: answered_of({}),
    expected_result: UNREADABLE_ANSWER_RESULT,
  },
  {
    label: 'an updatedAt that is no whole number as a failed check',
    outcome: answered_of(raw_user_answer_of('yesterday')),
    expected_result: UNREADABLE_ANSWER_RESULT,
  },
] as const;

describe('user update check', () => {
  it.each(CHECK_CASES)('reports $label', async ({ outcome, expected_result }) => {
    const check_result = await check_with_pipeline(scripted_pipeline_of([outcome]));
    expect(check_result).toEqual(expected_result);
  });

  it('asks for the updatedAt of the given user under its own request kind, without a token', async () => {
    const send_request = vi.fn(() => Promise.resolve(answered_of(raw_user_answer_of(STORED_UPDATED_AT))));
    await check_with_pipeline({ send_request });
    expect(send_request).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request_kind: USER_UPDATE_CHECK_REQUEST_KIND,
        access_token: null,
        query_variables: { [USER_UPDATED_AT_QUERY_VARIABLE.user_name]: CHECKED_USER_NAME },
      }),
    );
  });
});
