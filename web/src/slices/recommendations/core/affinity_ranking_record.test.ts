import * as valibot from 'valibot';
import { AFFINITY_KINDS } from './affinity_kind_constants';
import { describe, expect, test } from 'vitest';
import { affinity_ranking_record_schema } from './affinity_ranking_record';
import type { affinity_entry_record, affinity_ranking_record } from './affinity_ranking_record';

const GENRES_GROUP_NAME = 'genres';
const STUDIOS_GROUP_NAME = 'studios';
const ACTION_ITEM_KEY = 'Action';
const DRAMA_ITEM_KEY = 'Drama';
const STUDIO_ITEM_KEY = 41;
const FAVORITE_AFFINITY_VALUE = 7.5;
const DISLIKED_AFFINITY_VALUE = -4.25;
const OTHER_AFFINITY_VALUE = 1.5;
const UNKNOWN_KIND = 'loved';
const EXTRA_FIELD_NAME = 'note';

const ACTION_ENTRY: affinity_entry_record = { item_key: ACTION_ITEM_KEY, affinity_value: FAVORITE_AFFINITY_VALUE, kind: AFFINITY_KINDS.favorite, contributes: true };
const DRAMA_ENTRY: affinity_entry_record = { item_key: DRAMA_ITEM_KEY, affinity_value: DISLIKED_AFFINITY_VALUE, kind: AFFINITY_KINDS.disliked, contributes: true };
const STUDIO_ENTRY: affinity_entry_record = { item_key: STUDIO_ITEM_KEY, affinity_value: OTHER_AFFINITY_VALUE, kind: AFFINITY_KINDS.other, contributes: true };

const VALID_RANKING: affinity_ranking_record = [
  { group_name: GENRES_GROUP_NAME, entries: [ACTION_ENTRY, DRAMA_ENTRY] },
  { group_name: STUDIOS_GROUP_NAME, entries: [STUDIO_ENTRY] },
];

function ranking_is_accepted(candidate_ranking: unknown): boolean {
  return valibot.safeParse(affinity_ranking_record_schema, candidate_ranking).success;
}

function genres_with_entries(entries: readonly unknown[]): unknown {
  return [{ group_name: GENRES_GROUP_NAME, entries }];
}

const REJECTED_RANKING_CASES: readonly { readonly label: string; readonly candidate: unknown }[] = [
  { label: 'a repeated item key in one group', candidate: genres_with_entries([ACTION_ENTRY, DRAMA_ENTRY, ACTION_ENTRY]) },
  { label: 'a repeated group name', candidate: [VALID_RANKING[0], VALID_RANKING[0]] },
  { label: 'an unknown kind', candidate: genres_with_entries([{ ...ACTION_ENTRY, kind: UNKNOWN_KIND }]) },
  { label: 'an extra field in an entry', candidate: genres_with_entries([{ ...ACTION_ENTRY, [EXTRA_FIELD_NAME]: true }]) },
  { label: 'an extra field in a group', candidate: [{ group_name: GENRES_GROUP_NAME, entries: [], [EXTRA_FIELD_NAME]: true }] },
  { label: 'a value that is not finite', candidate: genres_with_entries([{ ...ACTION_ENTRY, affinity_value: Number.POSITIVE_INFINITY }]) },
  { label: 'a value that is not a number', candidate: genres_with_entries([{ ...ACTION_ENTRY, affinity_value: Number.NaN }]) },
  { label: 'an empty group name', candidate: [{ group_name: '', entries: [] }] },
  { label: 'an empty item key', candidate: genres_with_entries([{ ...ACTION_ENTRY, item_key: '' }]) },
  { label: 'an entry without a kind', candidate: genres_with_entries([{ item_key: ACTION_ITEM_KEY, affinity_value: FAVORITE_AFFINITY_VALUE }]) },
];

describe('affinity_ranking_record_schema', () => {
  test('a valid ranking parses and keeps every field', () => {
    expect(valibot.parse(affinity_ranking_record_schema, VALID_RANKING)).toEqual(VALID_RANKING);
  });

  test('an empty ranking and a group without entries parse', () => {
    expect(ranking_is_accepted([])).toBe(true);
    expect(ranking_is_accepted(genres_with_entries([]))).toBe(true);
  });

  test('the same item key in two different groups is accepted', () => {
    const shared_key_ranking = [
      { group_name: GENRES_GROUP_NAME, entries: [ACTION_ENTRY] },
      { group_name: STUDIOS_GROUP_NAME, entries: [ACTION_ENTRY] },
    ];
    expect(ranking_is_accepted(shared_key_ranking)).toBe(true);
  });

  test.each(REJECTED_RANKING_CASES)('rejects $label', ({ candidate }) => {
    expect(ranking_is_accepted(candidate)).toBe(false);
  });
});
