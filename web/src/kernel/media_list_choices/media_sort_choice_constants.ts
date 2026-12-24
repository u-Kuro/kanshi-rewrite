import { MEDIA_FIELD_NAMES } from '../media_fields/media_field_names';

// The sort keys of work/design/filters.md section 3. A sort by a score or a count starts its chain with that same value, so those keys reuse the value names.
export const SORT_KEY_ADJUSTED_SCORE = 'adjusted_score';
// The media own score. It is not shared with the user score of a list entry, which only has the same AniList name.
export const SORT_KEY_SCORE = 'score';
export const SORT_KEY_WEIGHTED_SCORE = MEDIA_FIELD_NAMES.weighted_score;
export const SORT_KEY_USER_SCORE = 'user_score';
export const SORT_KEY_POPULARITY = MEDIA_FIELD_NAMES.popularity;
export const SORT_KEY_TRENDING = MEDIA_FIELD_NAMES.trending;
export const SORT_KEY_FAVOURITES = MEDIA_FIELD_NAMES.favourites;
export const SORT_KEY_DATE_UPDATED = 'date_updated';
export const SORT_KEY_DATE_ADDED = 'date_added';
export const SORT_KEY_DATE = 'date';
export const SORT_KEYS = [
  SORT_KEY_ADJUSTED_SCORE,
  SORT_KEY_SCORE,
  SORT_KEY_WEIGHTED_SCORE,
  SORT_KEY_USER_SCORE,
  SORT_KEY_POPULARITY,
  SORT_KEY_TRENDING,
  SORT_KEY_FAVOURITES,
  SORT_KEY_DATE_UPDATED,
  SORT_KEY_DATE_ADDED,
  SORT_KEY_DATE,
] as const;
/** The old app opened on its recommender score, highest first. */
export const DEFAULT_SORT_KEY = SORT_KEY_ADJUSTED_SCORE;

export const SORT_DIRECTION_DESCENDING = 'descending';
export const SORT_DIRECTION_ASCENDING = 'ascending';
export const SORT_DIRECTIONS = [SORT_DIRECTION_DESCENDING, SORT_DIRECTION_ASCENDING] as const;
export const DEFAULT_SORT_DIRECTION = SORT_DIRECTION_DESCENDING;
