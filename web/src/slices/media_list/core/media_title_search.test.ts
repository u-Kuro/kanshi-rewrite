import { describe, expect, test } from 'vitest';
import type { media_filter_subject } from './media_filter_subject';
import { list_media_ids_of, make_subject } from './media_filter_subject_test_support';
import { search_media_subjects } from './media_title_search';

const ROMAJI_ONLY_ID = 11;
const BOTH_LATIN_ID = 12;
const NATIVE_ONLY_ID = 13;
const UNTITLED_ID = 14;

const TITLED_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: ROMAJI_ONLY_ID, title: { romaji: 'Sousou no Frieren', english: null, native: null } }),
  make_subject({ media_id: BOTH_LATIN_ID, title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan', native: null } }),
  make_subject({ media_id: NATIVE_ONLY_ID, title: { romaji: null, english: null, native: '葬送のフリーレン' } }),
  make_subject({ media_id: UNTITLED_ID }),
];

describe('searching a list by title', () => {
  test.each([
    ['one title of several', 'ATTACK ON', [BOTH_LATIN_ID]],
    ['a part that two titles share', ' no ', [ROMAJI_ONLY_ID, BOTH_LATIN_ID]],
    ['a native title', 'フリーレン', [NATIVE_ONLY_ID]],
    ['a text no title has', 'vinland', []],
    ['an empty text', '', [ROMAJI_ONLY_ID, BOTH_LATIN_ID, NATIVE_ONLY_ID, UNTITLED_ID]],
  ])('finds %s', (case_name, searched_text, expected_ids) => {
    expect(list_media_ids_of(search_media_subjects(TITLED_SUBJECTS, searched_text)), case_name).toEqual(expected_ids);
  });
});
