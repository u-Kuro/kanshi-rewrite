import { describe, expect, test } from 'vitest';
import {
  OUTCOME_ALL_VARIANTS_REJECTED,
  OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  ANILIST_ENTITY_ID_FIELD,
  ANILIST_PROGRESS_VOLUMES_FIELD,
  type pipeline_request,
} from '../../../kernel';
import { answered_of, failed_of, scripted_pipeline_of, sent_tokens_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { USER_LIST_STATUSES } from '../../user_list';
import { save_list_entry, type list_entry_change } from './save_list_entry';
import { SAVE_LIST_ENTRY_OUTCOME, SAVE_LIST_ENTRY_VARIABLE, SAVED_LIST_ENTRY_ANSWER_FIELD } from './save_list_entry_constants';

const EDITED_MEDIA_ID = 1;
const ACCESS_TOKEN = 'editing_test_token';
const EVERY_FIELD: list_entry_change = {
  media_id: EDITED_MEDIA_ID,
  list_status: USER_LIST_STATUSES.paused,
  score: 1,
  progress: 1 + 1,
  progress_volumes: 1,
};
const SAVED_ENTRY = { media: { [ANILIST_ENTITY_ID_FIELD]: EDITED_MEDIA_ID }, progress: 1, [ANILIST_PROGRESS_VOLUMES_FIELD]: 1, score: 0, status: USER_LIST_STATUSES.current };

async function sent_variables_of(change: list_entry_change): Promise<unknown> {
  const sent_requests: pipeline_request[] = [];
  const pipeline = scripted_pipeline_of([answered_of({ [SAVED_LIST_ENTRY_ANSWER_FIELD]: SAVED_ENTRY })], sent_requests);
  await save_list_entry({ pipeline, access_token: ACCESS_TOKEN, change });
  expect(sent_tokens_of(sent_requests)).toStrictEqual([ACCESS_TOKEN]);
  return JSON.parse(JSON.stringify(sent_requests[0]?.query_variables));
}

describe('save_list_entry', () => {
  test.each([
    {
      label: 'every changed field under its AniList name',
      change: EVERY_FIELD,
      expected_variables: {
        [SAVE_LIST_ENTRY_VARIABLE.media_id]: EDITED_MEDIA_ID,
        [SAVE_LIST_ENTRY_VARIABLE.list_status]: USER_LIST_STATUSES.paused,
        [SAVE_LIST_ENTRY_VARIABLE.score]: 1,
        [SAVE_LIST_ENTRY_VARIABLE.progress]: 1 + 1,
        [SAVE_LIST_ENTRY_VARIABLE.progress_volumes]: 1,
      },
    },
    {
      label: 'nothing for what did not change',
      change: { media_id: EDITED_MEDIA_ID, score: 0 },
      expected_variables: { [SAVE_LIST_ENTRY_VARIABLE.score]: 0, [SAVE_LIST_ENTRY_VARIABLE.media_id]: EDITED_MEDIA_ID },
    },
  ])('sends $label', async ({ change, expected_variables }) => {
    await expect(sent_variables_of(change)).resolves.toStrictEqual(expected_variables);
  });

  test.each([
    {
      label: 'the entry AniList answers with',
      outcome: answered_of({ [SAVED_LIST_ENTRY_ANSWER_FIELD]: SAVED_ENTRY }),
      expected_save: {
        outcome_kind: SAVE_LIST_ENTRY_OUTCOME.saved,
        entry_record: { media_id: EDITED_MEDIA_ID, list_status: USER_LIST_STATUSES.current, score: 0, progress: 1, progress_volumes: 1 },
      },
    },
    {
      label: 'a token AniList refuses',
      outcome: failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED),
      expected_save: { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.sign_in_required },
    },
    {
      label: 'a refused value, with what AniList said',
      outcome: failed_of(OUTCOME_ALL_VARIANTS_REJECTED, ['refused_value_message']),
      expected_save: { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.rejected, error_messages: ['refused_value_message'] },
    },
    {
      label: 'an outage',
      outcome: failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED),
      expected_save: { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.not_saved },
    },
    {
      label: 'an answer without the entry',
      outcome: answered_of({}),
      expected_save: { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.not_saved },
    },
  ])('reports $label', async ({ outcome, expected_save }) => {
    const saving = save_list_entry({ pipeline: scripted_pipeline_of([outcome]), access_token: ACCESS_TOKEN, change: EVERY_FIELD });
    await expect(saving).resolves.toStrictEqual(expected_save);
  });
});
