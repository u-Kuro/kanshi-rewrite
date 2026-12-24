import { LABEL_TEXTS, MEDIA_FORMAT, MEDIA_TITLE_FIELD_NAMES } from '../../../kernel';

/** The titles searched for, in the order the old app joined them. */
export const TRAILER_SEARCH_TITLE_KEYS = [MEDIA_TITLE_FIELD_NAMES.english, MEDIA_TITLE_FIELD_NAMES.romaji, MEDIA_TITLE_FIELD_NAMES.native] as const;
export const TRAILER_SEARCH_TITLE_SEPARATOR = ' | ';
export const DEFAULT_TRAILER_SEARCH_WORD = LABEL_TEXTS.media_type_anime;
export const TRAILER_SEARCH_WORDS_BY_FORMAT: ReadonlyMap<string, string> = new Map([
  [MEDIA_FORMAT.manga, LABEL_TEXTS.media_type_manga],
  [MEDIA_FORMAT.one_shot, LABEL_TEXTS.media_format_one_shot],
  [MEDIA_FORMAT.novel, LABEL_TEXTS.media_format_novel],
]);
export const YOUTUBE_SEARCH_URL_PREFIX = 'https://www.youtube.com/results?search_query=';
