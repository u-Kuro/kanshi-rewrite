import { expect, test, vi } from 'vitest';
import { create_log_channel, OUTCOME_OUTAGE_RETRIES_EXHAUSTED, RESPONSE_CLASS_AUTHENTICATION_FAILED, type anilist_request_pipeline } from '../kernel';
import { answered_entry_of } from '../kernel/anilist_request/answered_entry_test_support';
import { answered_of, failed_of, scripted_pipeline_of } from '../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { SAVE_LIST_ENTRY_OUTCOME } from '../slices/list_editing';
import { USER_LIST_STATUSES } from '../slices/user_list';
import { create_home_services } from './home_services';
import { open_home_database, sign_in, SIGNED_IN_ACCESS_TOKEN } from './home_test_support';
import { create_list_saving } from './list_saving';

const EDIT = { media_id: 7, progress: 2 };
const SAVE_ANSWER_FIELD = 'SaveMediaListEntry';
const TIMER_CHOICE_FIELD = 'toFake';
const PAST_THE_CONFIRMATION_WINDOW_MILLISECONDS = 600_000;
/** Once when the save answers, once when the list is read again. */
const LIST_CHANGES_AFTER_CONFIRMATION = 2;

async function open_list_saving(outcomes: Parameters<typeof scripted_pipeline_of>[0], is_signed_in: boolean) {
  const database = await open_home_database();
  const { account, notice_board } = create_home_services(database);
  if (is_signed_in) {
    await sign_in(database);
  }
  const sent_requests: Parameters<anilist_request_pipeline['send_request']>[0][] = [];
  const save_list_change = create_list_saving({
    database,
    account: { ...account, pipeline: scripted_pipeline_of(outcomes, sent_requests) },
    notices: notice_board.notices,
    write_log: create_log_channel().write_log,
  });
  const on_list_change = vi.fn<() => void>();
  return {
    on_list_change,
    sent_requests,
    is_asked_to_sign_in_again: () => account.reauthentication.is_reauthentication_required(),
    save_edit: async () => (await save_list_change(EDIT, { find_title: () => 'Seeded title', on_list_change })).outcome_kind,
  };
}

test('a signed-out save asks for a sign-in without calling it a new one', async () => {
  const saving = await open_list_saving([], false);
  await expect(saving.save_edit()).resolves.toBe(SAVE_LIST_ENTRY_OUTCOME.sign_in_required);
  expect(saving.is_asked_to_sign_in_again()).toBe(false);
});

test('a saved edit shows at once and the list is read again afterwards', async () => {
  const saved_answer = answered_of({ [SAVE_ANSWER_FIELD]: answered_entry_of(EDIT, USER_LIST_STATUSES.current) });
  const saving = await open_list_saving([saved_answer, failed_of(OUTCOME_OUTAGE_RETRIES_EXHAUSTED)], true);
  vi.useFakeTimers({ [TIMER_CHOICE_FIELD]: ['setTimeout', 'clearTimeout'] });
  try {
    await expect(saving.save_edit()).resolves.toBe(SAVE_LIST_ENTRY_OUTCOME.saved);
    expect(saving.on_list_change).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(PAST_THE_CONFIRMATION_WINDOW_MILLISECONDS);
    await vi.waitFor(() => {
      expect(saving.on_list_change).toHaveBeenCalledTimes(LIST_CHANGES_AFTER_CONFIRMATION);
    });
    // The save, then the read that checks it: without the token a private entry would look lost.
    expect(saving.sent_requests.map((request) => request.access_token)).toEqual([SIGNED_IN_ACCESS_TOKEN, SIGNED_IN_ACCESS_TOKEN]);
  } finally {
    vi.useRealTimers();
  }
});

test('a refused token asks the signed-in user to sign in again', async () => {
  const saving = await open_list_saving([failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED)], true);
  await expect(saving.save_edit()).resolves.toBe(SAVE_LIST_ENTRY_OUTCOME.sign_in_required);
  expect(saving.is_asked_to_sign_in_again()).toBe(true);
});
