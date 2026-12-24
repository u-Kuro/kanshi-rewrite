import { describe, expect, test } from 'vitest';
import { create_pipeline_over, create_recording_transport, read_sent_body } from './media_page_fetch_test_support';
import { data_answer, error_answer } from './media_page_fetch_test_support';
import { raw_data_of_page } from './media_page_fixtures_test_support';
import { MEDIA_PAGE_QUERY_VARIABLE } from './media_page_fetch_constants';
import { fetch_media_recheck } from './media_recheck_fetch';
import { RECHECK_ID_COUNT } from './media_update_fetch_constants';

const FIRST_ID = 1;
const BEYOND_ONE_WINDOW_ID = RECHECK_ID_COUNT + 1;
const STATUS_BROKEN = 400;

async function recheck_from(first_media_id: number, highest_media_id: number, choose_answer = () => data_answer(raw_data_of_page(false, []))) {
  const { transport, sent_requests } = create_recording_transport(choose_answer);
  const recheck = await fetch_media_recheck({
    pipeline: create_pipeline_over(transport),
    page_size: 1,
    log_error_messages: () => undefined,
    first_media_id,
    highest_media_id,
  });
  return { recheck, sent_requests };
}

describe('media re-check', () => {
  test.each([
    { window: 'moves on after a window below the highest id', from_id: FIRST_ID, highest_id: BEYOND_ONE_WINDOW_ID, asked_first: FIRST_ID, asked_count: RECHECK_ID_COUNT, next_id: BEYOND_ONE_WINDOW_ID },
    { window: 'starts over after the last window', from_id: BEYOND_ONE_WINDOW_ID, highest_id: BEYOND_ONE_WINDOW_ID, asked_first: BEYOND_ONE_WINDOW_ID, asked_count: 1, next_id: FIRST_ID },
    { window: 'starts over when the position lies past the highest id', from_id: BEYOND_ONE_WINDOW_ID, highest_id: FIRST_ID, asked_first: FIRST_ID, asked_count: 1, next_id: FIRST_ID },
  ])('$window', async ({ from_id, highest_id, asked_first, asked_count, next_id }) => {
    const { recheck, sent_requests } = await recheck_from(from_id, highest_id);
    expect(recheck?.next_first_media_id).toBe(next_id);
    const asked_ids = Array.from({ length: asked_count }, (_unused, id_offset) => asked_first + id_offset);
    expect(sent_requests.map((sent_request) => read_sent_body(sent_request).variables[MEDIA_PAGE_QUERY_VARIABLE.media_ids])).toEqual([asked_ids, asked_ids]);
  });

  test('gives nothing when a request fails, so the window is read again', async () => {
    const { recheck } = await recheck_from(FIRST_ID, FIRST_ID, () => error_answer(STATUS_BROKEN, 'the re-check test request is refused'));
    expect(recheck).toBeUndefined();
  });
});
