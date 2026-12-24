import { MEDIA_FIELD_NAMES, MEDIA_TYPE } from '../../../kernel';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';

export const MEDIA_TYPE_ANIME = MEDIA_TYPE.anime;
export const MEDIA_TYPE_MANGA = MEDIA_TYPE.manga;
export const MEDIA_TYPES = [MEDIA_TYPE_ANIME, MEDIA_TYPE_MANGA] as const;

/**
 * The columns of a feature row, named like the filterable model columns of the algorithm_filter slice (a name that a media field also has comes
 * from the kernel). The order is fixed: a row, its clusterings and the model index by it.
 */
export const NUMBER_COLUMNS = [
  MEDIA_FIELD_NAMES.weighted_score,
  MEDIA_FIELD_NAMES.popularity,
  ALGORITHM_FEATURES.favourites_rate,
  MEDIA_FIELD_NAMES.episodes,
  MEDIA_FIELD_NAMES.chapters,
  MEDIA_FIELD_NAMES.volumes,
  MEDIA_FIELD_NAMES.duration,
  ALGORITHM_FEATURES.tags_count,
  ALGORITHM_FEATURES.genres_count,
  ALGORITHM_FEATURES.studios_main_count,
  ALGORITHM_FEATURES.studios_credited_count,
  ALGORITHM_FEATURES.relations_count,
  MEDIA_FIELD_NAMES.season_year,
] as const;
export type number_column = (typeof NUMBER_COLUMNS)[number];

/** A 0 in these columns is a real value; in every other number column 0 means that nothing is known. */
export const ZERO_IS_REAL_NUMBER_COLUMNS: ReadonlySet<number_column> = new Set<number_column>([
  ALGORITHM_FEATURES.favourites_rate,
  ALGORITHM_FEATURES.relations_count,
]);

/** The fields with one value per title; the origin column holds the AniList media.source that replaces the old origin columns (D89). */
export const CATEGORICAL_COLUMNS = [
  ALGORITHM_FEATURES.media_type,
  MEDIA_FIELD_NAMES.format,
  MEDIA_FIELD_NAMES.season,
  ALGORITHM_FEATURES.country,
  MEDIA_FIELD_NAMES.release_status,
  ALGORITHM_FEATURES.origin,
] as const;
export type categorical_column = (typeof CATEGORICAL_COLUMNS)[number];

/** The multi-value fields that get a column per value. */
export const VALUE_COLUMNS = [MEDIA_FIELD_NAMES.genres, MEDIA_FIELD_NAMES.tags, ALGORITHM_FEATURES.relations] as const;

/** Every multi-value field that gets an affinity; the studio fields have no columns of their own. */
export const MULTI_VALUE_COLUMNS = [...VALUE_COLUMNS, ALGORITHM_FEATURES.studios_main, ALGORITHM_FEATURES.studios_credited] as const;
export type multi_value_column = (typeof MULTI_VALUE_COLUMNS)[number];
