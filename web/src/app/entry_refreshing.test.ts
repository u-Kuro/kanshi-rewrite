import { expect, test, vi } from 'vitest';
import answers_text from '../../../contracts/anilist/fixtures/entry_refresh.handwritten.json?raw';
import { create_log_channel, REFRESH_PRIORITY, RESPONSE_CLASS_AUTHENTICATION_FAILED } from '../kernel';
import { answered_of, failed_of, scripted_pipeline_of } from '../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import type { account_session_record } from '../slices/account';
import { read_user_list } from '../slices/user_list';
import { create_entry_refreshing } from './entry_refreshing';
import { open_home_database_with_list } from './home_test_support';

const { signed_in: LIST_ANSWER, signed_out: MEDIA_ONLY_ANSWER } = JSON.parse(answers_text) as Record<'signed_in' | 'signed_out', object>;
/** The fixture answers two media: the first is on the list, the second is not. */
const FIXTURE_LISTED_MEDIA_ID = 11;
const FIXTURE_UNLISTED_MEDIA_ID = 12;
const OTHER_LIST_OWNER = 'typed viewer';
const SIGNED_IN_NAME = 'refreshing viewer';
const SIGNED_IN_TOKEN = 'refreshing_token';
const LIVE_SESSION = { user_name: SIGNED_IN_NAME, access_token: SIGNED_IN_TOKEN, expires_at_milliseconds: Number.MAX_SAFE_INTEGER } as account_session_record;

interface refresh_setup {
  readonly outcome: Parameters<typeof scripted_pipeline_of>[0][number];
  readonly list_owner: string;
  readonly is_signed_in: boolean;
}

/** Asks for one opened entry and waits until the refresh either announced an answer or logged a failure. */
async function refresh_opened_entry({ outcome, list_owner, is_signed_in }: refresh_setup) {
  const database = await open_home_database_with_list(list_owner);
  const pipeline = scripted_pipeline_of([outcome]);
  const send_request = vi.spyOn(pipeline, 'send_request');
  const log_channel = create_log_channel();
  const on_log = vi.fn();
  log_channel.install_sink(on_log);
  const refreshing = create_entry_refreshing({
    database,
    account: { pipeline, now_milliseconds: () => Date.now() },
    write_log: log_channel.write_log,
    read_session: () => Promise.resolve(is_signed_in ? LIVE_SESSION : null),
  });
  const on_refreshed = vi.fn();
  refreshing.watch_refreshed_entries(on_refreshed);
  refreshing.scheduler.request_refresh(FIXTURE_LISTED_MEDIA_ID, REFRESH_PRIORITY.opened);
  await vi.waitFor(() => {
    expect(on_refreshed.mock.calls.length + on_log.mock.calls.length).toBe(1);
  });
  return { database, send_request, on_refreshed, on_log };
}

test.each([
  {
    case_label: 'the signed-in list is stored',
    answer: LIST_ANSWER,
    list_owner: SIGNED_IN_NAME,
    access_token: SIGNED_IN_TOKEN,
    listed_ids: [FIXTURE_LISTED_MEDIA_ID],
    unlisted_media_ids: [FIXTURE_UNLISTED_MEDIA_ID],
  },
  { case_label: 'nobody is signed in', answer: MEDIA_ONLY_ANSWER, list_owner: OTHER_LIST_OWNER, access_token: null, listed_ids: [], unlisted_media_ids: [] },
  { case_label: 'another list is stored', answer: LIST_ANSWER, list_owner: OTHER_LIST_OWNER, access_token: SIGNED_IN_TOKEN, listed_ids: [], unlisted_media_ids: [] },
])('the list part is stored and announced only for its owner: $case_label', async (refresh_case) => {
  const { answer, list_owner, access_token, listed_ids, unlisted_media_ids } = refresh_case;
  const refresh = await refresh_opened_entry({ outcome: answered_of(answer), list_owner, is_signed_in: access_token !== null });
  const list_entries = listed_ids.map((media_id) => ({ media_id }));
  expect(refresh.send_request.mock.calls).toMatchObject([[{ access_token }]]);
  expect(refresh.on_refreshed.mock.calls).toMatchObject([[{ list_entries, unlisted_media_ids }]]);
  expect((await read_user_list(refresh.database)).entries).toMatchObject(list_entries);
});

test('a failed refresh only reaches the log', async () => {
  const outcome = failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED);
  const refresh = await refresh_opened_entry({ outcome, list_owner: OTHER_LIST_OWNER, is_signed_in: false });
  expect(refresh.on_log).toHaveBeenCalledTimes(1);
  expect(refresh.on_refreshed).not.toHaveBeenCalled();
});
