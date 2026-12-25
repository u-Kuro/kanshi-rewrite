import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, MEDIA_FIELD_NAMES, SORT_KEY_ADJUSTED_SCORE, SORT_KEY_SCORE } from '../../../kernel';

/** The fields a custom dislike can target. Relations, title and the other fields without a condition are not offered. */
export const CUSTOM_DISLIKE_FIELDS = {
  type: MEDIA_FIELD_NAMES.type,
  score: SORT_KEY_SCORE,
  adjusted_score: SORT_KEY_ADJUSTED_SCORE,
  weighted_score: MEDIA_FIELD_NAMES.weighted_score,
  episodes: MEDIA_FIELD_NAMES.episodes,
  chapters: MEDIA_FIELD_NAMES.chapters,
  volumes: MEDIA_FIELD_NAMES.volumes,
  duration: MEDIA_FIELD_NAMES.duration,
  country_of_origin: 'country_of_origin',
  popularity: MEDIA_FIELD_NAMES.popularity,
  favourites: MEDIA_FIELD_NAMES.favourites,
  format: MEDIA_FIELD_NAMES.format,
  genres: MEDIA_FIELD_NAMES.genres,
  release_status: MEDIA_FIELD_NAMES.release_status,
  tags: MEDIA_FIELD_NAMES.tags,
  main_studios: 'main_studios',
  credited_studios: 'credited_studios',
  start_year: 'start_year',
  season_year: MEDIA_FIELD_NAMES.season_year,
  source: MEDIA_FIELD_NAMES.source,
  licensed: 'licensed',
} as const;

export type custom_dislike_field_name = (typeof CUSTOM_DISLIKE_FIELDS)[keyof typeof CUSTOM_DISLIKE_FIELDS];
export type custom_dislike_condition_kind = typeof CONDITION_KIND_SET | typeof CONDITION_KIND_NUMBER | typeof CONDITION_KIND_SWITCH;

export const CUSTOM_DISLIKE_FIELD_NAMES: readonly custom_dislike_field_name[] = Object.values(CUSTOM_DISLIKE_FIELDS);

/** Each field takes exactly one kind of condition. The record schema refuses any other. */
export const CUSTOM_DISLIKE_FIELD_KINDS: Readonly<Record<custom_dislike_field_name, custom_dislike_condition_kind>> = {
  type: CONDITION_KIND_SET,
  score: CONDITION_KIND_NUMBER,
  adjusted_score: CONDITION_KIND_NUMBER,
  weighted_score: CONDITION_KIND_NUMBER,
  episodes: CONDITION_KIND_NUMBER,
  chapters: CONDITION_KIND_NUMBER,
  volumes: CONDITION_KIND_NUMBER,
  duration: CONDITION_KIND_NUMBER,
  country_of_origin: CONDITION_KIND_SET,
  popularity: CONDITION_KIND_NUMBER,
  favourites: CONDITION_KIND_NUMBER,
  format: CONDITION_KIND_SET,
  genres: CONDITION_KIND_SET,
  release_status: CONDITION_KIND_SET,
  tags: CONDITION_KIND_SET,
  main_studios: CONDITION_KIND_SET,
  credited_studios: CONDITION_KIND_SET,
  start_year: CONDITION_KIND_NUMBER,
  season_year: CONDITION_KIND_NUMBER,
  source: CONDITION_KIND_SET,
  licensed: CONDITION_KIND_SWITCH,
};
