import { expect, test } from 'vitest';
import { VALID_MEDIA_ENTRY_RECORD } from '../../catalog/core/media_entry_fixtures_test_support';
import { EMPTY_MEDIA_LIBRARY } from '../browser/media_library_test_support';
import { LIST_FIRST_ENTRY, LIST_SECOND_ENTRY } from '../../user_list/browser/user_list_store_test_support';
import { ENTRY_REFRESH_FETCH_KIND } from './entry_refresh_constants';
import type { refreshed_entries } from './entry_refresh_fetch';
import { apply_entry_refresh_to_library, type media_library } from './media_library';

const LISTED_MEDIA_ID = 11;
const UNLISTED_MEDIA_ID = 12;
const UNTOUCHED_MEDIA_ID = 13;
const REFRESHED_POPULARITY = VALID_MEDIA_ENTRY_RECORD.popularity + 1;

const subject_of = (media_id: number) => ({
  entry: { ...VALID_MEDIA_ENTRY_RECORD, media_id },
  detail_facts: null,
  user_entry: { ...LIST_FIRST_ENTRY, media_id },
  scores: null,
});
const patch_of = (media_id: number) => ({ ...VALID_MEDIA_ENTRY_RECORD, media_id, popularity: REFRESHED_POPULARITY });
const LIBRARY: media_library = {
  ...EMPTY_MEDIA_LIBRARY,
  subjects: [subject_of(UNTOUCHED_MEDIA_ID), subject_of(UNLISTED_MEDIA_ID), subject_of(LISTED_MEDIA_ID)],
};

/** Applies an answer for these media to the library and returns the resulting subjects. */
function subjects_after(media_ids: number[], list_entries: refreshed_entries['list_entries'], unlisted_media_ids: number[]) {
  const answer = { fetch_kind: ENTRY_REFRESH_FETCH_KIND.refreshed, patches: media_ids.map(patch_of), list_entries, unlisted_media_ids };
  return apply_entry_refresh_to_library(LIBRARY, answer).subjects;
}
const user_entries_of = (subjects: media_library['subjects']) => subjects.map((subject) => subject.user_entry);

test('a refresh changes only the answered subjects and keeps their order', () => {
  const list_entry = { ...LIST_SECOND_ENTRY, media_id: LISTED_MEDIA_ID };
  const [untouched, ...changed] = subjects_after([LISTED_MEDIA_ID, UNLISTED_MEDIA_ID], [list_entry], [UNLISTED_MEDIA_ID]);
  expect(untouched).toBe(LIBRARY.subjects[0]);
  const refreshed_entry_of = (media_id: number) => ({ media_id, popularity: REFRESHED_POPULARITY });
  expect(changed).toMatchObject([
    { entry: refreshed_entry_of(UNLISTED_MEDIA_ID), user_entry: null },
    { entry: refreshed_entry_of(LISTED_MEDIA_ID), user_entry: list_entry },
  ]);
});

test('an answer without a list part leaves the list entries as they were', () => {
  expect(user_entries_of(subjects_after([LISTED_MEDIA_ID], [], []))).toStrictEqual(user_entries_of(LIBRARY.subjects));
});
