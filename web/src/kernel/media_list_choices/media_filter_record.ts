import * as valibot from 'valibot';
import { number_condition_schema, set_condition_schema, switch_condition_schema, text_condition_schema } from '../filter_condition/filter_condition_schema';
import { STUDIO_ROLES } from './studio_role_constants';

/**
 * Every filter of the media list as one record. Each facet holds one condition of the kind its widget needs (work/design/filters.md section 2).
 * A condition that is off passes every entry, so the default record (media_filter_defaults) changes nothing.
 * The hidden mode belongs to each category and is not stored here. The facets user_status and user_score read the user's own list.
 */
export const media_filter_record_schema = valibot.strictObject({
  title: text_condition_schema,
  type: set_condition_schema,
  format: set_condition_schema,
  release_status: set_condition_schema,
  country_of_origin: set_condition_schema,
  season: set_condition_schema,
  relative_seasons: set_condition_schema,
  source: set_condition_schema,
  genres: set_condition_schema,
  tags: set_condition_schema,
  tag_categories: set_condition_schema,
  studios: set_condition_schema,
  studio_role: valibot.picklist(STUDIO_ROLES),
  relation_types: set_condition_schema,
  user_status: set_condition_schema,
  shown_list: set_condition_schema,
  episodes: number_condition_schema,
  chapters: number_condition_schema,
  volumes: number_condition_schema,
  duration: number_condition_schema,
  weighted_score: number_condition_schema,
  popularity: number_condition_schema,
  trending: number_condition_schema,
  favourites: number_condition_schema,
  season_year: number_condition_schema,
  start_year: number_condition_schema,
  end_year: number_condition_schema,
  genre_count: number_condition_schema,
  tag_count: number_condition_schema,
  relation_count: number_condition_schema,
  tag_rank: number_condition_schema,
  user_score: number_condition_schema,
  licensed: switch_condition_schema,
  has_trailer: switch_condition_schema,
  unseen_prequel: switch_condition_schema,
  next_sequel: switch_condition_schema,
  anime_adapted: switch_condition_schema,
  unseen_progress: switch_condition_schema,
});

export type media_filter_record = valibot.InferOutput<typeof media_filter_record_schema>;
export type media_filter_field_name = keyof media_filter_record;
