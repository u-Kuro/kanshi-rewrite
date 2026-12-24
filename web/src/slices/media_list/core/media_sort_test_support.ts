import type { media_sort_values } from './media_sort_values';

/** Sort values where every number that is not given is unknown. */
export function values_of(listed_media_id: number, known_values: Partial<media_sort_values>): media_sort_values {
  return {
    media_id: listed_media_id,
    adjusted_score: null,
    score: null,
    weighted_score: null,
    user_score: null,
    popularity: null,
    trending: null,
    favourites: null,
    start_time: null,
    updated_time: null,
    added_time: null,
    ...known_values,
  };
}
