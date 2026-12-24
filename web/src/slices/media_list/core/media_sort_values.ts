/** The numbers one media is sorted by. A number that is unknown for this media is null and sorts last in both directions (D147). The times are UTC milliseconds. */
export interface media_sort_values {
  readonly media_id: number;
  readonly adjusted_score: number | null;
  readonly score: number | null;
  readonly weighted_score: number | null;
  readonly user_score: number | null;
  readonly popularity: number | null;
  readonly trending: number | null;
  readonly favourites: number | null;
  readonly start_time: number | null;
  readonly updated_time: number | null;
  readonly added_time: number | null;
}

export type media_sort_value_name = keyof media_sort_values;
