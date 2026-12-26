import { MEDIA_FIELD_NAMES } from '../../../kernel';

/**
 * The model columns the user can leave out of training (filters.md section 4): 13 numbers, 6 categorical columns and 5 value sets.
 * The four origin columns that D26 drops are not offered, one origin column stands for them.
 * A name that a media entry field also has comes from the kernel, the others are written here.
 */
export const ALGORITHM_FEATURES = {
  weighted_score: MEDIA_FIELD_NAMES.weighted_score,
  popularity: MEDIA_FIELD_NAMES.popularity,
  favourites_rate: 'favourites_rate',
  duration: MEDIA_FIELD_NAMES.duration,
  volumes: MEDIA_FIELD_NAMES.volumes,
  chapters: MEDIA_FIELD_NAMES.chapters,
  episodes: MEDIA_FIELD_NAMES.episodes,
  tags_count: 'tags_count',
  genres_count: 'genres_count',
  studios_main_count: 'studios_main_count',
  studios_credited_count: 'studios_credited_count',
  relations_count: 'relations_count',
  season_year: MEDIA_FIELD_NAMES.season_year,
  media_type: 'media_type',
  format: MEDIA_FIELD_NAMES.format,
  season: MEDIA_FIELD_NAMES.season,
  country: 'country',
  release_status: MEDIA_FIELD_NAMES.release_status,
  origin: 'origin',
  genres: MEDIA_FIELD_NAMES.genres,
  tags: MEDIA_FIELD_NAMES.tags,
  relations: MEDIA_FIELD_NAMES.relations,
  studios_main: 'studios_main',
  studios_credited: 'studios_credited',
} as const;

export type algorithm_feature_name = (typeof ALGORITHM_FEATURES)[keyof typeof ALGORITHM_FEATURES];

export const ALGORITHM_FEATURE_NAMES: readonly algorithm_feature_name[] = Object.values(ALGORITHM_FEATURES);

/** The features in which a title has at most one named value. */
export const SINGLE_VALUE_FEATURE_NAMES = [
  ALGORITHM_FEATURES.media_type,
  ALGORITHM_FEATURES.format,
  ALGORITHM_FEATURES.season,
  ALGORITHM_FEATURES.country,
  ALGORITHM_FEATURES.release_status,
  ALGORITHM_FEATURES.origin,
] as const;

/** The features in which a title can have several named values. */
export const MULTI_VALUE_FEATURE_NAMES = [
  ALGORITHM_FEATURES.genres,
  ALGORITHM_FEATURES.tags,
  ALGORITHM_FEATURES.relations,
  ALGORITHM_FEATURES.studios_main,
  ALGORITHM_FEATURES.studios_credited,
] as const;

/** The features whose values can each be included or excluded. A number feature can only be switched off whole. */
export const VALUE_FEATURE_NAMES: readonly algorithm_feature_name[] = [...SINGLE_VALUE_FEATURE_NAMES, ...MULTI_VALUE_FEATURE_NAMES];
