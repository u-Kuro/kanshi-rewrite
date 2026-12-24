import { describe, expect, test, vi } from 'vitest';
import { RESPONSE_CLASS_AUTHENTICATION_FAILED } from '../../../kernel';
import { answered_of, failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { answered_entry_of } from '../../../kernel/anilist_request/answered_entry_test_support';
import { USER_LIST_STATUSES } from '../../user_list';
import { SAVE_LIST_ENTRY_OUTCOME, SAVED_LIST_ENTRY_ANSWER_FIELD } from '../core/save_list_entry_constants';
import { save_confirmed_edit } from './save_confirmed_edit';
import type { edit_confirmation } from './edit_confirmation';

const EDITED_MEDIA_ID = 7;
const EDIT = { media_id: EDITED_MEDIA_ID, progress: 2 };
const ANSWERED_ENTRY = answered_entry_of(EDIT, USER_LIST_STATUSES.current);

describe('save_confirmed_edit', () => {
  test.each([
    [
      'hands a saved entry to the confirmation',
      answered_of({ [SAVED_LIST_ENTRY_ANSWER_FIELD]: ANSWERED_ENTRY }),
      SAVE_LIST_ENTRY_OUTCOME.saved,
      [[EDIT, expect.objectContaining(EDIT)]],
    ],
    ['confirms nothing when the save fails', failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED), SAVE_LIST_ENTRY_OUTCOME.sign_in_required, []],
  ])('%s', async (label, outcome, expected_outcome_kind, expected_confirmations) => {
    const confirm_edit = vi.fn<edit_confirmation['confirm_edit']>(() => Promise.resolve());
    const save_result = await save_confirmed_edit({ pipeline: scripted_pipeline_of([outcome]), access_token: 'drawer_token', change: EDIT }, { confirm_edit });
    expect(save_result.outcome_kind, label).toBe(expected_outcome_kind);
    expect(confirm_edit.mock.calls).toStrictEqual(expected_confirmations);
  });
});
