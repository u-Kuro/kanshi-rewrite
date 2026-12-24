import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { notice } from '../../../kernel';
import { USER_LIST_FETCH_KIND, USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import type { list_edit_difference } from '../core/edit_comparison';
import { EDIT_REFRESH_DEBOUNCE_MS } from '../core/edit_confirmation_constants';
import { create_edit_confirmation, type refetched_user_list } from './edit_confirmation';

const FIRST_SHOW = 1;
const SECOND_SHOW = 1 + 1;

function stored_entry_of(media_id: number, score: number): user_list_entry_record {
  return { score, media_id, progress: 0, progress_volumes: 0, list_status: USER_LIST_STATUSES.current };
}

function list_of(...entries: user_list_entry_record[]): refetched_user_list {
  return { fetch_kind: USER_LIST_FETCH_KIND.complete, entries };
}

function watched_confirmation(refetch_list: () => Promise<refetched_user_list>) {
  const raised_notices: notice[] = [];
  const worded_differences: (readonly list_edit_difference[])[] = [];
  const stored_scores: number[] = [];
  const rejections: unknown[] = [];
  const confirmation = create_edit_confirmation({
    store_entry: (saved_entry) => Promise.resolve(stored_scores.push(saved_entry.score)),
    refetch_list,
    begin_notice_run: () => ({
      dispatch_notice: (raised) => {
        raised_notices.push(raised);
        return 'presented';
      },
    }),
    message_of: (differences) => {
      worded_differences.push(differences);
      return 'not saved as sent';
    },
    report_refetch_rejection: (rejection) => rejections.push(rejection),
  });
  return { confirmation, raised_notices, worded_differences, stored_scores, rejections };
}

async function edit_scores(watched: ReturnType<typeof watched_confirmation>, ...media_ids: number[]): Promise<void> {
  await Promise.all(media_ids.map((media_id) => watched.confirmation.confirm_edit({ media_id, score: 1 }, stored_entry_of(media_id, 1))));
}

async function pass_window(): Promise<void> {
  await vi.advanceTimersByTimeAsync(EDIT_REFRESH_DEBOUNCE_MS);
}

async function edit_then_pass(watched: ReturnType<typeof watched_confirmation>, media_id: number): Promise<void> {
  await edit_scores(watched, media_id);
  await pass_window();
}

describe('create_edit_confirmation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('shares one refetch between edits inside the window and stays quiet when all match', async () => {
    const refetch_list = vi.fn(() => Promise.resolve(list_of(stored_entry_of(FIRST_SHOW, 1), stored_entry_of(SECOND_SHOW, 1))));
    const watched = watched_confirmation(refetch_list);
    await edit_scores(watched, FIRST_SHOW, SECOND_SHOW);
    await pass_window();
    expect(refetch_list).toHaveBeenCalledTimes(1);
    expect(watched.raised_notices).toHaveLength(0);
  });

  test('raises one notice that names only the edited fields that differ', async () => {
    const watched = watched_confirmation(() => Promise.resolve(list_of(stored_entry_of(FIRST_SHOW, 0))));
    await watched.confirmation.confirm_edit({ media_id: FIRST_SHOW, score: 1, progress: 0 }, stored_entry_of(FIRST_SHOW, 1));
    await edit_scores(watched, SECOND_SHOW);
    await pass_window();
    expect(watched.raised_notices).toHaveLength(1);
    expect(watched.worded_differences).toStrictEqual([
      [
        { media_id: FIRST_SHOW, field_names: ['score'] },
        { media_id: SECOND_SHOW, field_names: ['score'] },
      ],
    ]);
  });

  test('raises nothing when the refetch fails or is rejected', async () => {
    const refusal = new Error('store write refused');
    const answers = [Promise.resolve<refetched_user_list>({ fetch_kind: USER_LIST_FETCH_KIND.failed })];
    const watched = watched_confirmation(() => answers.shift() ?? Promise.reject(refusal));
    await edit_then_pass(watched, FIRST_SHOW);
    await edit_then_pass(watched, SECOND_SHOW);
    expect(watched.raised_notices).toStrictEqual([]);
    expect(watched.rejections).toStrictEqual([refusal]);
  });

  test('puts an edit made during a refetch back over the list and checks it with the next one', async () => {
    let refetch_count = 0;
    const watched = watched_confirmation(async () => {
      refetch_count += 1;
      if (refetch_count === 1) {
        await watched.confirmation.confirm_edit({ media_id: FIRST_SHOW, progress: 0 }, stored_entry_of(FIRST_SHOW, 1));
      }
      return list_of(stored_entry_of(FIRST_SHOW, 0));
    });
    await edit_scores(watched, FIRST_SHOW);
    await pass_window();
    expect(watched.stored_scores).toStrictEqual([1, 1, 1]);
    expect(watched.worded_differences).toStrictEqual([]);
    await pass_window();
    expect(watched.worded_differences.flat()).toStrictEqual([{ media_id: FIRST_SHOW, field_names: ['score'] }]);
  });
});
