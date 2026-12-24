import { MEDIA_TITLE_FIELD_NAMES } from '../../../kernel';
import { ANILIST_ENTITY_ID_FIELD, ANILIST_EPISODE_FIELD, ANILIST_MEDIA_OBJECT_FIELD, ANILIST_NAME_FIELD, ANILIST_STATUS_FIELD, ANILIST_UPDATED_AT_FIELD, MEDIA_FIELD_NAMES } from '../../../kernel';

/** The two answers of adapt_media_object. */
export const MEDIA_ADAPTATION_KIND = { adapted: 'adapted', skipped: 'skipped' } as const;

/** The name AniList uses for the id of a media, of a related media and of a trailer video. */
export const ANILIST_ID_FIELD = ANILIST_ENTITY_ID_FIELD;

/** Reported as the failed field when the whole media object is not an object. */
export const WHOLE_MEDIA_OBJECT_FIELD = ANILIST_MEDIA_OBJECT_FIELD;

/** The names AniList uses in one media object, as the media page query asks for them (contracts/anilist/media_page.graphql). */
export const RAW_MEDIA_FIELD = {
  updated_at: ANILIST_UPDATED_AT_FIELD,
  title: 'title',
  type: MEDIA_FIELD_NAMES.type,
  format: MEDIA_FIELD_NAMES.format,
  release_status: ANILIST_STATUS_FIELD,
  source: MEDIA_FIELD_NAMES.source,
  weighted_score: 'weightedScore',
  popularity: MEDIA_FIELD_NAMES.popularity,
  favourites: MEDIA_FIELD_NAMES.favourites,
  trending: MEDIA_FIELD_NAMES.trending,
  id_mal: 'idMal',
  is_licensed: 'isLicensed',
  country_of_origin: 'countryOfOrigin',
  start_date: 'startDate',
  end_date: 'endDate',
  season: MEDIA_FIELD_NAMES.season,
  season_year: 'seasonYear',
  chapters: MEDIA_FIELD_NAMES.chapters,
  duration: MEDIA_FIELD_NAMES.duration,
  episodes: MEDIA_FIELD_NAMES.episodes,
  previous_aired_episode: 'previousAiringEpisode',
  volumes: MEDIA_FIELD_NAMES.volumes,
  genres: MEDIA_FIELD_NAMES.genres,
  tags: MEDIA_FIELD_NAMES.tags,
  studios: MEDIA_FIELD_NAMES.studios,
  relations: MEDIA_FIELD_NAMES.relations,
  cover_image: 'coverImage',
  banner_image: 'bannerImage',
  description: 'description',
  trailer: 'trailer',
} as const;

export const RAW_TITLE_FIELD = MEDIA_TITLE_FIELD_NAMES;
export const RAW_PREVIOUS_AIRING_FIELD = { episode: ANILIST_EPISODE_FIELD } as const;
export const RAW_COVER_FIELD = { large: 'large' } as const;
export const RAW_TRAILER_FIELD = { site: 'site', thumbnail: 'thumbnail' } as const;
export const RAW_CONNECTION_FIELD = { edges: 'edges' } as const;
export const RAW_EDGE_FIELD = { node: 'node', is_main: 'isMain', relation_type: 'relationType' } as const;
export const RAW_STUDIO_FIELD = { name: ANILIST_NAME_FIELD, is_animation_studio: 'isAnimationStudio' } as const;
export const RAW_DATE_FIELD = { year: 'year', month: 'month', day: 'day' } as const;

/** Media.mediaListEntry: the signed-in user's entry, asked for by the entry refresh. */
export const RAW_LIST_ENTRY_OF_MEDIA_FIELD = 'mediaListEntry';
