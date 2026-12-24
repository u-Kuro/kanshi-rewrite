import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import { build_anilist_page_url } from './media_anilist_page_url';

const ANIME_MEDIA_ID = 21;
const MANGA_MEDIA_ID = 30013;

describe('AniList page url', () => {
  it('builds the anime and manga pages from the type and the id', () => {
    expect(build_anilist_page_url(MEDIA_TYPE.anime, ANIME_MEDIA_ID)).toBe('https://anilist.co/anime/21');
    expect(build_anilist_page_url(MEDIA_TYPE.manga, MANGA_MEDIA_ID)).toBe('https://anilist.co/manga/30013');
  });

  it('has no page for a type AniList added later', () => {
    expect(build_anilist_page_url(UNRECOGNIZED_ENUM_VALUE, ANIME_MEDIA_ID)).toBeNull();
  });
});
