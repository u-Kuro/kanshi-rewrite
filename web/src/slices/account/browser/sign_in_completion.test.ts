import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import {
  MILLISECONDS_PER_SECOND,
  OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
  SECONDS_PER_MINUTE,
  type pipeline_outcome,
} from '../../../kernel';
import { failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { LOGIN_PENDING_MINUTES, SIGN_IN_OUTCOME } from '../core/account_constants';
import { read_account_session, sign_out } from './account_store';
import { open_account_database, open_waiting_database, SIGN_IN_STARTED_AT, SIGNED_IN_USER_NAME, VIEWER_ANSWER } from './account_test_support';
import { complete_sign_in } from './sign_in_completion';

const REDIRECT_FRAGMENT = '#access_token=redirected_test_token';
const PENDING_LIMIT = LOGIN_PENDING_MINUTES * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;

function finish(database: IDBDatabase, outcomes: readonly pipeline_outcome[], now_milliseconds = SIGN_IN_STARTED_AT) {
  return complete_sign_in({ database, pipeline: scripted_pipeline_of(outcomes), page_fragment: REDIRECT_FRAGMENT, now_milliseconds });
}

async function expect_signed_out(database: IDBDatabase): Promise<void> {
  await expect(read_account_session(database)).resolves.toBeNull();
}

describe('complete_sign_in', () => {
  test('stores the token and the user once the Viewer request answers, until sign out', async () => {
    const database = await open_waiting_database();
    await expect(finish(database, [VIEWER_ANSWER])).resolves.toBe(SIGN_IN_OUTCOME.signed_in);
    await expect(read_account_session(database)).resolves.toMatchObject({
      access_token: 'redirected_test_token',
      user_name: SIGNED_IN_USER_NAME,
    });
    await sign_out(database);
    await expect_signed_out(database);
  });

  test.each([
    {
      label: 'no sign-in was started, without sending the token',
      open_database: open_account_database,
      outcomes: [],
      returned_at: SIGN_IN_STARTED_AT,
      expected_outcome: SIGN_IN_OUTCOME.ignored,
    },
    {
      label: 'the token returns after the pending time',
      open_database: open_waiting_database,
      outcomes: [],
      returned_at: SIGN_IN_STARTED_AT + PENDING_LIMIT + 1,
      expected_outcome: SIGN_IN_OUTCOME.ignored,
    },
    {
      label: 'the Viewer request fails',
      open_database: open_waiting_database,
      outcomes: [failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED)],
      returned_at: SIGN_IN_STARTED_AT,
      expected_outcome: SIGN_IN_OUTCOME.failed,
    },
  ])('stores nothing when $label', async ({ open_database, outcomes, returned_at, expected_outcome }) => {
    const database = await open_database();
    await expect(finish(database, outcomes, returned_at)).resolves.toBe(expected_outcome);
    await expect_signed_out(database);
  });

  test('lets a sign out win over a Viewer request that is still running', async () => {
    const database = await open_waiting_database();
    const outcome = await complete_sign_in({
      database,
      pipeline: { send_request: () => sign_out(database).then(() => VIEWER_ANSWER) },
      page_fragment: REDIRECT_FRAGMENT,
      now_milliseconds: SIGN_IN_STARTED_AT,
    });
    expect(outcome).toBe(SIGN_IN_OUTCOME.ignored);
    await expect_signed_out(database);
  });

});
