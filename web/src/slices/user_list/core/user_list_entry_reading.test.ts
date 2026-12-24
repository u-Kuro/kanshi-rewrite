import { expect, test } from 'vitest';
import { read_user_list_entry_record } from './user_list_chunk_adapter';
import { RAW_LIST_ENTRY_FIELD } from './user_list_chunk_adapter_constants';
import { raw_entry_of } from './user_list_chunk_test_support';
import { USER_LIST_STATUSES } from './user_list_statuses';

test('reads the volume progress AniList leaves empty as no volumes read', () => {
  const unread_entry = { media_id: 1, list_status: USER_LIST_STATUSES.completed, score: 1, progress: 0, progress_volumes: 0 };
  const raw_entry = { ...raw_entry_of(unread_entry), [RAW_LIST_ENTRY_FIELD.progress_volumes]: null };
  expect(read_user_list_entry_record(raw_entry)).toStrictEqual(unread_entry);
});
