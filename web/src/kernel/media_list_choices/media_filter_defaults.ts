import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, CONDITION_KIND_TEXT, FILTER_CHOICE_ANY, SET_ACTION_INCLUDE } from '../filter_condition/filter_condition_constants';
import { type number_condition, type set_condition, type switch_condition, type text_condition } from '../filter_condition/filter_condition_schema';
import { STUDIO_ROLE_ANY_CREDITED } from './studio_role_constants';
import type { media_filter_record } from './media_filter_record';

export function create_off_set_condition(): set_condition {
  return { condition_kind: CONDITION_KIND_SET, action: SET_ACTION_INCLUDE, mode: FILTER_CHOICE_ANY, values: [] };
}

export function create_off_number_condition(): number_condition {
  return { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: false };
}

export function create_off_switch_condition(): switch_condition {
  return { condition_kind: CONDITION_KIND_SWITCH, state: FILTER_CHOICE_ANY };
}

export function create_off_text_condition(): text_condition {
  return { condition_kind: CONDITION_KIND_TEXT, needle: '' };
}

/** The record with every condition off. Every call returns new objects, so a caller may change what it gets. */
export function create_default_media_filters(): media_filter_record {
  return {
    title: create_off_text_condition(),
    type: create_off_set_condition(),
    format: create_off_set_condition(),
    release_status: create_off_set_condition(),
    country_of_origin: create_off_set_condition(),
    season: create_off_set_condition(),
    relative_seasons: create_off_set_condition(),
    source: create_off_set_condition(),
    genres: create_off_set_condition(),
    tags: create_off_set_condition(),
    tag_categories: create_off_set_condition(),
    studios: create_off_set_condition(),
    studio_role: STUDIO_ROLE_ANY_CREDITED,
    relation_types: create_off_set_condition(),
    user_status: create_off_set_condition(),
    shown_list: create_off_set_condition(),
    episodes: create_off_number_condition(),
    chapters: create_off_number_condition(),
    volumes: create_off_number_condition(),
    duration: create_off_number_condition(),
    weighted_score: create_off_number_condition(),
    popularity: create_off_number_condition(),
    trending: create_off_number_condition(),
    favourites: create_off_number_condition(),
    season_year: create_off_number_condition(),
    start_year: create_off_number_condition(),
    end_year: create_off_number_condition(),
    genre_count: create_off_number_condition(),
    tag_count: create_off_number_condition(),
    relation_count: create_off_number_condition(),
    tag_rank: create_off_number_condition(),
    user_score: create_off_number_condition(),
    licensed: create_off_switch_condition(),
    has_trailer: create_off_switch_condition(),
    unseen_prequel: create_off_switch_condition(),
    next_sequel: create_off_switch_condition(),
    anime_adapted: create_off_switch_condition(),
    unseen_progress: create_off_switch_condition(),
  };
}
