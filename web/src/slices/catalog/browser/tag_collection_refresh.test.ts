import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { RESPONSE_CLASS_DATA } from '../../../kernel';
import type { anilist_request_pipeline } from '../../../kernel';
import { TAG_ANSWER_FIELD, TAG_COLLECTION_AGE_MILLISECONDS, UNKNOWN_TAG_RETRY_MILLISECONDS } from '../core/tag_collection_constants';
import { open_test_catalog_database } from './catalog_store_test_support';
import { create_tag_collection_refresher } from './tag_collection_refresh';

const KNOWN_TAG = 'Achromatic';
const UNKNOWN_TAG = 'Brand New Tag';
const FIRST_TIME = 1000;
const ONE_REQUEST = 1;
const TWO_REQUESTS = 2;
const ANSWERED_TAGS = [{ name: KNOWN_TAG, description: null }];

async function set_up_refresher() {
  const database = await open_test_catalog_database();
  const clock = { now: FIRST_TIME };
  const answer = { outcome_kind: RESPONSE_CLASS_DATA as string, tags: ANSWERED_TAGS };
  const send_request = vi.fn(() =>
    Promise.resolve({ outcome_kind: answer.outcome_kind, answered_data: { [TAG_ANSWER_FIELD]: answer.tags }, error_messages: [] }),
  );
  const refresh = create_tag_collection_refresher({
    database,
    now_milliseconds: () => clock.now,
    pipeline: { send_request } as unknown as anilist_request_pipeline,
    log_error_messages: vi.fn(),
  });
  return { clock, answer, send_request, refresh };
}

async function set_up_fetched_copy() {
  const set_up = await set_up_refresher();
  await set_up.refresh([]);
  return set_up;
}

type refresher_set_up = Awaited<ReturnType<typeof set_up_refresher>>;

async function expect_requests_after_unknown_tag({ send_request, refresh }: refresher_set_up, request_count: number) {
  await refresh([UNKNOWN_TAG]);
  expect(send_request).toHaveBeenCalledTimes(request_count);
}

describe('tag collection refresh', () => {
  it('fetches once, stores the copy and shares one running request', async () => {
    const { send_request, refresh } = await set_up_refresher();
    const [first, second] = await Promise.all([refresh([]), refresh([])]);
    expect(first).toEqual(second);
    expect((await refresh([KNOWN_TAG]))?.descriptions).toEqual({ [KNOWN_TAG]: '' });
    expect(send_request).toHaveBeenCalledTimes(ONE_REQUEST);
  });

  it.each<{ case_name: string; spoil_answer: (answer: refresher_set_up['answer']) => void }>([
    { case_name: 'fails', spoil_answer: (answer) => (answer.outcome_kind = 'failure') },
    { case_name: 'is empty', spoil_answer: (answer) => (answer.tags = []) },
  ])('asks again when the copy is old, and keeps it when the answer $case_name', async ({ spoil_answer }) => {
    const set_up = await set_up_fetched_copy();
    spoil_answer(set_up.answer);
    set_up.clock.now += TAG_COLLECTION_AGE_MILLISECONDS;
    expect((await set_up.refresh([]))?.fetched_at).toBe(FIRST_TIME);
    expect(set_up.send_request).toHaveBeenCalledTimes(TWO_REQUESTS);
  });

  it('asks for an unknown shown tag only after the retry wait', async () => {
    const set_up = await set_up_fetched_copy();
    await expect_requests_after_unknown_tag(set_up, ONE_REQUEST);
    set_up.clock.now += UNKNOWN_TAG_RETRY_MILLISECONDS;
    await expect_requests_after_unknown_tag(set_up, TWO_REQUESTS);
  });
});
