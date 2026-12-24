const ANIME_TEXT = 'ANIME';
const MANGA_TEXT = 'MANGA';
const NOVEL_TEXT = 'NOVEL';
const OTHER_TEXT = 'OTHER';
const TV_TEXT = 'TV';
const OVA_TEXT = 'OVA';
const ONA_TEXT = 'ONA';

/** AniList MediaType. It replaces reading "/anime/" or "/manga/" out of the media url. */
export const MEDIA_TYPE = { anime: ANIME_TEXT, manga: MANGA_TEXT } as const;
/** AniList MediaFormat. The manga and novel formats share their texts with the media type and the media source. */
export const MEDIA_FORMAT = {
  television: TV_TEXT,
  tv_short: 'TV_SHORT',
  movie: 'MOVIE',
  special: 'SPECIAL',
  ova: OVA_TEXT,
  ona: ONA_TEXT,
  music: 'MUSIC',
  manga: MANGA_TEXT,
  novel: NOVEL_TEXT,
  one_shot: 'ONE_SHOT',
} as const;
/** AniList MediaStatus. */
export const MEDIA_RELEASE_STATUS = {
  finished: 'FINISHED',
  releasing: 'RELEASING',
  not_yet_released: 'NOT_YET_RELEASED',
  cancelled: 'CANCELLED',
  hiatus: 'HIATUS',
} as const;
/** AniList MediaSource, the origin of the story. */
export const MEDIA_SOURCE = {
  original: 'ORIGINAL',
  manga: MANGA_TEXT,
  light_novel: 'LIGHT_NOVEL',
  visual_novel: 'VISUAL_NOVEL',
  video_game: 'VIDEO_GAME',
  other: OTHER_TEXT,
  novel: NOVEL_TEXT,
  doujinshi: 'DOUJINSHI',
  anime: ANIME_TEXT,
  web_novel: 'WEB_NOVEL',
  live_action: 'LIVE_ACTION',
  game: 'GAME',
  comic: 'COMIC',
  multimedia_project: 'MULTIMEDIA_PROJECT',
  picture_book: 'PICTURE_BOOK',
} as const;
/** AniList MediaSeason. */
export const MEDIA_SEASON = { winter: 'WINTER', spring: 'SPRING', summer: 'SUMMER', fall: 'FALL' } as const;
/** AniList MediaRelation as returned by relationType(version: 3), which adds SAME_UNIVERSE. */
export const MEDIA_RELATION_TYPE = {
  adaptation: 'ADAPTATION',
  prequel: 'PREQUEL',
  sequel: 'SEQUEL',
  parent: 'PARENT',
  side_story: 'SIDE_STORY',
  character: 'CHARACTER',
  summary: 'SUMMARY',
  alternative: 'ALTERNATIVE',
  spin_off: 'SPIN_OFF',
  other: OTHER_TEXT,
  source: 'SOURCE',
  compilation: 'COMPILATION',
  contains: 'CONTAINS',
  same_universe: 'SAME_UNIVERSE',
} as const;
/** The sites AniList names for a trailer. */
export const TRAILER_SITE = { youtube: 'youtube', dailymotion: 'dailymotion' } as const;

export const MEDIA_TYPE_VALUES = Object.values(MEDIA_TYPE);
export const MEDIA_FORMAT_VALUES = Object.values(MEDIA_FORMAT);
export const MEDIA_RELEASE_STATUS_VALUES = Object.values(MEDIA_RELEASE_STATUS);
export const MEDIA_SOURCE_VALUES = Object.values(MEDIA_SOURCE);
export const MEDIA_SEASON_VALUES = Object.values(MEDIA_SEASON);
export const MEDIA_RELATION_TYPE_VALUES = Object.values(MEDIA_RELATION_TYPE);
export const TRAILER_SITE_VALUES = Object.values(TRAILER_SITE);

/** Stored in place of an enum text that AniList sends and this app does not know yet, so one new text never loses a record. */
export const UNRECOGNIZED_ENUM_VALUE = 'UNRECOGNIZED';
