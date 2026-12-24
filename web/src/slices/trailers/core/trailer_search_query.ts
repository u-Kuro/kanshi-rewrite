import {
  DEFAULT_TRAILER_SEARCH_WORD,
  TRAILER_SEARCH_TITLE_KEYS,
  TRAILER_SEARCH_TITLE_SEPARATOR,
  TRAILER_SEARCH_WORDS_BY_FORMAT,
  YOUTUBE_SEARCH_URL_PREFIX,
} from './trailer_search_constants';

export type searched_titles = Readonly<Record<(typeof TRAILER_SEARCH_TITLE_KEYS)[number], string | null>>;

/** The titles without blanks and without repeats that differ only by letter case. */
function distinct_titles(titles: searched_titles): string[] {
  const titles_by_lowered_text = new Map<string, string>();
  for (const title_key of TRAILER_SEARCH_TITLE_KEYS) {
    const title = titles[title_key]?.trim() ?? '';
    const lowered_title = title.toLowerCase();
    if (title !== '' && !titles_by_lowered_text.has(lowered_title)) {
      titles_by_lowered_text.set(lowered_title, title);
    }
  }
  return [...titles_by_lowered_text.values()];
}

/** The YouTube keyword search for a media, or null when it has no title to search for. */
export function build_trailer_search_url(titles: searched_titles, format: string | null): string | null {
  const found_titles = distinct_titles(titles);
  if (found_titles.length === 0) {
    return null;
  }
  const joined_titles = found_titles.join(TRAILER_SEARCH_TITLE_SEPARATOR);
  const title_group = found_titles.length > 1 ? `(${joined_titles})` : joined_titles;
  const format_word = TRAILER_SEARCH_WORDS_BY_FORMAT.get(format ?? '') ?? DEFAULT_TRAILER_SEARCH_WORD;
  return `${YOUTUBE_SEARCH_URL_PREFIX}${encodeURIComponent(`${title_group} ${format_word}`)}`;
}
