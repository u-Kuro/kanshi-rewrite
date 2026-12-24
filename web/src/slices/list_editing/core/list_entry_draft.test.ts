import { describe, expect, test } from 'vitest';
import { drag_closes_drawer } from './drawer_drag';
import { list_entry_draft_of, read_list_entry_draft, type list_entry_draft } from './list_entry_draft';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';

const SHOW_ID = 1;
const STORED_SHOW: user_list_entry_record = { progress_volumes: 0, media_id: SHOW_ID, score: 0, progress: 1, list_status: USER_LIST_STATUSES.current };
const UNTOUCHED = list_entry_draft_of(STORED_SHOW);

describe('read_list_entry_draft', () => {
  test.each([
    { label: 'an untouched draft', typed: {}, is_invalid: false },
    { label: 'emptied texts', typed: { score_text: '', progress_text: ' ' }, is_invalid: false },
    { label: 'a score above the maximum', typed: { score_text: '101' }, is_invalid: true },
    { label: 'a fraction of an episode', typed: { progress_text: '1.5' }, is_invalid: true },
    { label: 'a negative volume count', typed: { volumes_text: '-1' }, is_invalid: true },
  ])('has nothing to save for $label', ({ typed, is_invalid }) => {
    const draft: list_entry_draft = { ...UNTOUCHED, ...typed };
    expect(read_list_entry_draft(SHOW_ID, STORED_SHOW, draft)).toStrictEqual({ change: null, is_invalid });
  });

  test('sends only the fields that differ from the stored entry', () => {
    const draft = { ...UNTOUCHED, list_status: USER_LIST_STATUSES.completed, score_text: '90' };
    const reading = read_list_entry_draft(SHOW_ID, STORED_SHOW, draft);
    expect(reading.change).toStrictEqual({ media_id: SHOW_ID, list_status: USER_LIST_STATUSES.completed, score: Number(draft.score_text) });
  });

  test('sends just what was filled in for an entry that is not on the list', () => {
    const draft = { ...list_entry_draft_of(null), volumes_text: '1' };
    expect(read_list_entry_draft(SHOW_ID, null, draft).change).toStrictEqual({ progress_volumes: 1, media_id: SHOW_ID });
  });
});

describe('drag_closes_drawer', () => {
  const drawer_height = Number('300');

  test('closes after a long downward drag and stays open otherwise', () => {
    const outcomes = ['101', '100', '-200'].map((distance_text) => drag_closes_drawer(Number(distance_text), drawer_height));
    expect(outcomes).toStrictEqual([true, false, false]);
  });
});
