import { MEDIA_FORMAT } from '../../../kernel';

/** The three kinds of title that get a popularity mode of their own, named like the popularity fields of the recommendation summary. */
export const POPULARITY_KIND_ANIME = 'anime';
export const POPULARITY_KIND_MANGA = 'manga';
export const POPULARITY_KIND_NOVEL = 'novel';
export const POPULARITY_KINDS = [POPULARITY_KIND_ANIME, POPULARITY_KIND_MANGA, POPULARITY_KIND_NOVEL] as const;

/** The AniList format TV; the test support of the feature rows reuses it, so the text exists once. */
export const FORMAT_TV = MEDIA_FORMAT.television;
/** The AniList formats of the anime kind (the old ANIME_FORMATS). */
export const ANIME_KIND_FORMATS: ReadonlySet<string> = new Set([
  FORMAT_TV,
  MEDIA_FORMAT.movie,
  MEDIA_FORMAT.ona,
  MEDIA_FORMAT.special,
  MEDIA_FORMAT.tv_short,
  MEDIA_FORMAT.ova,
]);
/** The one AniList format of the novel kind. */
export const NOVEL_KIND_FORMAT = MEDIA_FORMAT.novel;
/** The AniList formats of the manga kind: the format MANGA and one shot. */
export const MANGA_KIND_FORMATS: ReadonlySet<string> = new Set([MEDIA_FORMAT.manga, MEDIA_FORMAT.one_shot]);
