import type { label_key } from '../../../kernel';
import { FEATURE_LABEL_KEYS } from '../../../kernel';
import { AFFINITY_KINDS } from '../../recommendations';
import type { CONTENT_BASES, affinity_kind, number_column } from '../../recommendations';

export type affinity_group_name = keyof typeof CONTENT_BASES | number_column;

/** The label of every ranked feature group. The key order is the order of the group picker: the item groups, then the number groups in column order. */
export const AFFINITY_GROUP_LABEL_KEYS = {
  genres: FEATURE_LABEL_KEYS.genres,
  tags: FEATURE_LABEL_KEYS.tags,
  studios: FEATURE_LABEL_KEYS.studios,
  media_types: FEATURE_LABEL_KEYS.media_type,
  formats: FEATURE_LABEL_KEYS.format,
  seasons: FEATURE_LABEL_KEYS.season,
  countries: FEATURE_LABEL_KEYS.country,
  release_statuses: FEATURE_LABEL_KEYS.release_status,
  sources: FEATURE_LABEL_KEYS.origin,
  weighted_score: FEATURE_LABEL_KEYS.weighted_score,
  popularity: FEATURE_LABEL_KEYS.popularity,
  favourites_rate: FEATURE_LABEL_KEYS.favourites_rate,
  episodes: FEATURE_LABEL_KEYS.episodes,
  chapters: FEATURE_LABEL_KEYS.chapters,
  volumes: FEATURE_LABEL_KEYS.volumes,
  duration: FEATURE_LABEL_KEYS.duration,
  tags_count: FEATURE_LABEL_KEYS.tags_count,
  genres_count: FEATURE_LABEL_KEYS.genres_count,
  studios_main_count: FEATURE_LABEL_KEYS.studios_main_count,
  studios_credited_count: FEATURE_LABEL_KEYS.studios_credited_count,
  relations_count: FEATURE_LABEL_KEYS.relations_count,
  season_year: FEATURE_LABEL_KEYS.season_year,
} as const satisfies Readonly<Record<affinity_group_name, label_key>>;

/** The label of every kind of affinity. The key order is the order of the filter. */
export const AFFINITY_KIND_LABEL_KEYS = {
  [AFFINITY_KINDS.favorite]: 'affinity_likes',
  [AFFINITY_KINDS.disliked]: 'affinity_dislikes',
  [AFFINITY_KINDS.other]: 'affinity_others',
} as const satisfies Readonly<Record<affinity_kind, label_key>>;

export const FILTER_AFFINITY_KINDS = Object.keys(AFFINITY_KIND_LABEL_KEYS) as readonly affinity_kind[];
