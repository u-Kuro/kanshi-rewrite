import { expect, test } from 'vitest';
import { MEDIA_FORMAT } from '../../../kernel';
import { YOUTUBE_SEARCH_URL_PREFIX } from './trailer_search_constants';
import { build_trailer_search_url } from './trailer_search_query';
import type { searched_titles } from './trailer_search_query';

const NO_TITLES: searched_titles = { english: null, romaji: null, native: null };
const ROMAJI_ONLY: searched_titles = { ...NO_TITLES, romaji: 'Mushishi' };

function searched_text(titles: searched_titles, format: string | null): string {
  return decodeURIComponent(build_trailer_search_url(titles, format)?.slice(YOUTUBE_SEARCH_URL_PREFIX.length) ?? '');
}

test('several titles are grouped in the old order, repeats by letter case dropped', () => {
  const titles = { english: ' Frieren ', romaji: 'FRIEREN', native: 'Sousou' };
  expect(searched_text(titles, MEDIA_FORMAT.television)).toBe('(Frieren | Sousou) Anime');
});

test.each([
  [MEDIA_FORMAT.manga, 'Mushishi Manga'],
  [MEDIA_FORMAT.one_shot, 'Mushishi One Shot'],
  [MEDIA_FORMAT.novel, 'Mushishi Novel'],
  [null, 'Mushishi Anime'],
])('one title has no parentheses and format %s gives %s', (format, expected_text) => {
  expect(searched_text(ROMAJI_ONLY, format)).toBe(expected_text);
});

test('the query is encoded, and a media without titles has no search', () => {
  expect(build_trailer_search_url(ROMAJI_ONLY, null)).toBe(`${YOUTUBE_SEARCH_URL_PREFIX}Mushishi%20Anime`);
  expect(build_trailer_search_url({ ...NO_TITLES, english: '  ' }, null)).toBeNull();
});
