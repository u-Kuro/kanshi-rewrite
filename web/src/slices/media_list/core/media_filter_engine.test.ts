import { describe, expect, test } from 'vitest';
import {
  NUMBER_RANGE_MODE_INSIDE,
  NUMBER_RANGE_MODE_OUTSIDE,
  SET_ACTION_EXCLUDE,
  SET_ACTION_INCLUDE,
  SET_MODE_ALL,
  SWITCH_STATE_NO,
  SWITCH_STATE_YES,
  type switch_condition,
} from '../../../kernel';
import { create_default_media_filters, create_off_switch_condition } from './media_filter_defaults';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_record } from './media_filter_record';
import { filters_with, list_media_ids_passing, make_subject, range_choice, set_choice, year_only, type range_bounds } from './media_filter_subject_test_support';

type engine_case_entry = readonly [expected_media_ids: readonly number[], filters: media_filter_record];

const ALPHA_ID = 1;
const BETA_ID = 2;
const GAMMA_ID = 3;
const DELTA_ID = 4;
const EPSILON_ID = 5;
const ZETA_ID = 6;
const ALL_MEDIA_IDS: readonly number[] = [ALPHA_ID, BETA_ID, GAMMA_ID, DELTA_ID, EPSILON_ID, ZETA_ID];

const SUBJECTS: readonly media_filter_subject[] = [
  make_subject(
    {
      media_id: ALPHA_ID,
      title: { romaji: 'Fixture Alpha Saga', english: 'Alpha Saga English', native: null },
      format: 'TV',
      release_status: 'FINISHED',
      country_of_origin: 'JP',
      season: 'SPRING',
      source: 'MANGA',
      genres: ['Action', 'Comedy'],
      tags: [
        { name: 'fixture tag one', rank: 90, category: 'fixture category' },
        { name: 'fixture tag two', rank: 80, category: 'fixture category' },
      ],
      relations: [{ relation_type: 'SEQUEL', related_media_id: BETA_ID }],
      episodes: 12,
      weighted_score: 80,
      popularity: 500,
      trending: 10,
      favourites: 100,
      season_year: 2020,
      start_date: year_only({ year: 2020 }),
      end_date: year_only({ year: 2020 }),
      is_licensed: true,
    },
    { duration_minutes: 24, has_trailer: true },
  ),
  make_subject(
    {
      media_id: BETA_ID,
      title: { romaji: 'Fixture Beta Film', english: null, native: null },
      format: 'MOVIE',
      release_status: 'FINISHED',
      country_of_origin: 'JP',
      source: 'ORIGINAL',
      genres: ['Drama'],
      episodes: 1,
      weighted_score: 90,
      popularity: 900,
      favourites: 300,
      start_date: year_only({ year: 2015 }),
      end_date: year_only({ year: 2015 }),
      is_licensed: false,
    },
    { duration_minutes: 110, has_trailer: false },
  ),
  make_subject({
    media_id: GAMMA_ID,
    title: { romaji: null, english: 'Gamma Chronicle', native: null },
    type: 'MANGA',
    format: 'MANGA',
    release_status: 'RELEASING',
    country_of_origin: 'KR',
    genres: ['Action', 'Romance'],
    chapters: 150,
    volumes: 12,
    weighted_score: 70,
    popularity: 300,
    trending: 5,
    favourites: 50,
    start_date: year_only({ year: 2018 }),
  }),
  make_subject(
    {
      media_id: DELTA_ID,
      title: { romaji: 'Fixture Delta Run', english: null, native: null },
      format: 'TV',
      release_status: 'RELEASING',
      country_of_origin: 'JP',
      season: 'FALL',
      source: 'LIGHT_NOVEL',
      genres: ['Comedy'],
      episodes: 24,
      popularity: 100,
      trending: 20,
      favourites: 10,
      season_year: 2023,
      start_date: year_only({ year: 2023 }),
      is_licensed: true,
    },
    { duration_minutes: null, has_trailer: true },
  ),
  make_subject(
    {
      media_id: EPSILON_ID,
      type: 'MANGA',
      format: 'ONE_SHOT',
      release_status: 'FINISHED',
      country_of_origin: 'JP',
      source: 'ORIGINAL',
      chapters: 1,
      volumes: 1,
      weighted_score: 60,
      popularity: 50,
      favourites: 5,
      start_date: year_only({ year: 2010 }),
      end_date: year_only({ year: 2010 }),
      is_licensed: false,
    },
    { duration_minutes: null, has_trailer: false },
  ),
  make_subject(
    {
      media_id: ZETA_ID,
      title: { romaji: 'Fixture Zeta Ova', english: null, native: null },
      format: 'OVA',
      release_status: 'CANCELLED',
      country_of_origin: 'CN',
      season: 'WINTER',
      source: 'WEB_NOVEL',
      genres: ['Romance', 'Drama'],
      episodes: 3,
      weighted_score: 85,
      popularity: 700,
      trending: 3,
      favourites: 200,
      season_year: 2021,
      start_date: year_only({ year: 2021 }),
      end_date: year_only({ year: 2021 }),
      is_licensed: true,
    },
    { duration_minutes: 45, has_trailer: true },
  ),
];

function switch_choice(state: switch_condition['state']): switch_condition {
  return { ...create_off_switch_condition(), state };
}

function title_with_needle(needle: string): media_filter_record['title'] {
  return { ...create_default_media_filters().title, needle };
}

function list_passing_media_ids(filters: media_filter_record): readonly number[] {
  return list_media_ids_passing(filters, SUBJECTS);
}

const MEDIA_IDS_ALPHA_BETA_DELTA_ZETA: readonly number[] = [ALPHA_ID, BETA_ID, DELTA_ID, ZETA_ID];
const MEDIA_IDS_ALPHA_DELTA_ZETA: readonly number[] = [ALPHA_ID, DELTA_ID, ZETA_ID];
const MEDIA_IDS_ALPHA_DELTA: readonly number[] = [ALPHA_ID, DELTA_ID];
const MEDIA_IDS_ALPHA_GAMMA_EPSILON_ZETA: readonly number[] = [ALPHA_ID, GAMMA_ID, EPSILON_ID, ZETA_ID];
const MEDIA_IDS_ALPHA_GAMMA_DELTA_EPSILON: readonly number[] = [ALPHA_ID, GAMMA_ID, DELTA_ID, EPSILON_ID];
const MEDIA_IDS_ALPHA: readonly number[] = [ALPHA_ID];
const MEDIA_IDS_BETA_EPSILON: readonly number[] = [BETA_ID, EPSILON_ID];
const MEDIA_IDS_BETA_GAMMA_DELTA_EPSILON_ZETA: readonly number[] = [BETA_ID, GAMMA_ID, DELTA_ID, EPSILON_ID, ZETA_ID];

const BOUNDS_0_TO_0: range_bounds = { lower_edge: 0, upper_edge: 0 };
const BOUNDS_2_TO_2: range_bounds = { lower_edge: 2, upper_edge: 2 };
const BOUNDS_2_TO_5: range_bounds = { lower_edge: 2, upper_edge: 5 };
const BOUNDS_4_TO_20: range_bounds = { lower_edge: 4, upper_edge: 20 };
const BOUNDS_10_TO_24: range_bounds = { lower_edge: 10, upper_edge: 24 };
const BOUNDS_24_TO_60: range_bounds = { lower_edge: 24, upper_edge: 60 };
const BOUNDS_80_TO_90: range_bounds = { lower_edge: 80, upper_edge: 90 };
const BOUNDS_2000_TO_2030: range_bounds = { lower_edge: 2000, upper_edge: 2030 };
const BOUNDS_2015_TO_2020: range_bounds = { lower_edge: 2015, upper_edge: 2020 };
const FORMAT_VALUES_TV_AND_MOVIE: readonly string[] = ['TV', 'MOVIE'];
const SEASON_VALUES_SPRING_AND_FALL: readonly string[] = ['SPRING', 'FALL'];
const GENRE_VALUES_ACTION_AND_DRAMA: readonly string[] = ['Action', 'Drama'];

/** Both filters are named by Match Any Filter; the format condition includes or excludes. */
function pooled_genres_and_format(format_action: Parameters<typeof set_choice>[0]): media_filter_record {
  return filters_with({
    match_any_filter: set_choice(SET_ACTION_INCLUDE, ['genres', 'format']),
    genres: set_choice(SET_ACTION_INCLUDE, GENRE_VALUES_ACTION_AND_DRAMA),
    format: set_choice(format_action, FORMAT_VALUES_TV_AND_MOVIE),
  });
}

const ENGINE_CASES: Readonly<Record<string, engine_case_entry>> = {
  type_include_anime: [MEDIA_IDS_ALPHA_BETA_DELTA_ZETA, filters_with({ type: set_choice(SET_ACTION_INCLUDE, ['ANIME']) })],
  type_exclude_anime: [[GAMMA_ID, EPSILON_ID], filters_with({ type: set_choice(SET_ACTION_EXCLUDE, ['ANIME']) })],
  match_any_filter_pools_the_named_genres_and_format: [[ALPHA_ID, BETA_ID, GAMMA_ID, DELTA_ID, ZETA_ID], pooled_genres_and_format(SET_ACTION_INCLUDE)],
  match_any_filter_keeps_a_named_exclusion_on_its_own: [[GAMMA_ID, ZETA_ID], pooled_genres_and_format(SET_ACTION_EXCLUDE)],
  format_include_tv_and_movie: [[ALPHA_ID, BETA_ID, DELTA_ID], filters_with({ format: set_choice(SET_ACTION_INCLUDE, FORMAT_VALUES_TV_AND_MOVIE) })],
  release_status_include_releasing: [[GAMMA_ID, DELTA_ID], filters_with({ release_status: set_choice(SET_ACTION_INCLUDE, ['RELEASING']) })],
  country_include_jp: [[ALPHA_ID, BETA_ID, DELTA_ID, EPSILON_ID], filters_with({ country_of_origin: set_choice(SET_ACTION_INCLUDE, ['JP']) })],
  season_include_spring_and_fall_never_matches_a_missing_season: [MEDIA_IDS_ALPHA_DELTA, filters_with({ season: set_choice(SET_ACTION_INCLUDE, SEASON_VALUES_SPRING_AND_FALL) })],
  season_exclude_spring_passes_a_missing_season: [MEDIA_IDS_BETA_GAMMA_DELTA_EPSILON_ZETA, filters_with({ season: set_choice(SET_ACTION_EXCLUDE, ['SPRING']) })],
  source_include_original: [MEDIA_IDS_BETA_EPSILON, filters_with({ source: set_choice(SET_ACTION_INCLUDE, ['ORIGINAL']) })],
  source_exclude_original_passes_a_missing_source: [[ALPHA_ID, GAMMA_ID, DELTA_ID, ZETA_ID], filters_with({ source: set_choice(SET_ACTION_EXCLUDE, ['ORIGINAL']) })],
  genres_include_any_of_action_and_drama: [[ALPHA_ID, BETA_ID, GAMMA_ID, ZETA_ID], filters_with({ genres: set_choice(SET_ACTION_INCLUDE, GENRE_VALUES_ACTION_AND_DRAMA) })],
  genres_include_all_of_action_and_comedy: [MEDIA_IDS_ALPHA, filters_with({ genres: set_choice(SET_ACTION_INCLUDE, ['Action', 'Comedy'], SET_MODE_ALL) })],
  genres_exclude_comedy_passes_an_entry_without_genres: [[BETA_ID, GAMMA_ID, EPSILON_ID, ZETA_ID], filters_with({ genres: set_choice(SET_ACTION_EXCLUDE, ['Comedy']) })],
  episodes_inside_10_to_24_includes_both_edges_and_keeps_manga: [MEDIA_IDS_ALPHA_GAMMA_DELTA_EPSILON, filters_with({ episodes: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_10_TO_24) })],
  episodes_inside_10_to_24_with_include_missing: [MEDIA_IDS_ALPHA_GAMMA_DELTA_EPSILON, filters_with({ episodes: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_10_TO_24, true) })],
  episodes_outside_4_to_20_keeps_manga: [MEDIA_IDS_BETA_GAMMA_DELTA_EPSILON_ZETA, filters_with({ episodes: range_choice(NUMBER_RANGE_MODE_OUTSIDE, BOUNDS_4_TO_20) })],
  episodes_outside_4_to_20_with_include_missing: [MEDIA_IDS_BETA_GAMMA_DELTA_EPSILON_ZETA, filters_with({ episodes: range_choice(NUMBER_RANGE_MODE_OUTSIDE, BOUNDS_4_TO_20, true) })],
  weighted_score_inside_80_to_90: [[ALPHA_ID, BETA_ID, ZETA_ID], filters_with({ weighted_score: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_80_TO_90) })],
  start_year_inside_2015_to_2020: [[ALPHA_ID, BETA_ID, GAMMA_ID], filters_with({ start_year: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_2015_TO_2020) })],
  end_year_inside_2000_to_2030_skips_a_missing_end: [[ALPHA_ID, BETA_ID, EPSILON_ID, ZETA_ID], filters_with({ end_year: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_2000_TO_2030) })],
  end_year_inside_2000_to_2030_with_include_missing_passes_all: [ALL_MEDIA_IDS, filters_with({ end_year: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_2000_TO_2030, true) })],
  genre_count_inside_2_to_2: [[ALPHA_ID, GAMMA_ID, ZETA_ID], filters_with({ genre_count: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_2_TO_2) })],
  duration_inside_24_to_60_reads_the_detail_facts_and_keeps_manga: [MEDIA_IDS_ALPHA_GAMMA_EPSILON_ZETA, filters_with({ duration: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_24_TO_60) })],
  duration_inside_24_to_60_with_include_missing_passes_unknown_durations: [[ALPHA_ID, GAMMA_ID, DELTA_ID, EPSILON_ID, ZETA_ID], filters_with({ duration: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_24_TO_60, true) })],
  trending_inside_0_to_0: [MEDIA_IDS_BETA_EPSILON, filters_with({ trending: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_0_TO_0) })],
  tag_count_inside_2_to_5: [MEDIA_IDS_ALPHA, filters_with({ tag_count: range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_2_TO_5) })],
  licensed_yes_skips_an_unknown_licence: [MEDIA_IDS_ALPHA_DELTA_ZETA, filters_with({ licensed: switch_choice(SWITCH_STATE_YES) })],
  licensed_no: [MEDIA_IDS_BETA_EPSILON, filters_with({ licensed: switch_choice(SWITCH_STATE_NO) })],
  has_trailer_yes_skips_an_entry_without_detail_facts: [MEDIA_IDS_ALPHA_DELTA_ZETA, filters_with({ has_trailer: switch_choice(SWITCH_STATE_YES) })],
  has_trailer_no: [MEDIA_IDS_BETA_EPSILON, filters_with({ has_trailer: switch_choice(SWITCH_STATE_NO) })],
  title_search_ignores_letter_case_and_reads_every_title: [[GAMMA_ID], filters_with({ title: title_with_needle('CHRONICLE') })],
  title_search_finds_the_english_title: [MEDIA_IDS_ALPHA, filters_with({ title: title_with_needle('saga english') })],
  title_search_for_a_shared_word_skips_an_entry_without_titles: [MEDIA_IDS_ALPHA_BETA_DELTA_ZETA, filters_with({ title: title_with_needle('fixture') })],
  two_facets_combine_with_and: [MEDIA_IDS_ALPHA_DELTA, filters_with({ type: set_choice(SET_ACTION_INCLUDE, ['ANIME']), format: set_choice(SET_ACTION_INCLUDE, ['TV']) })],
};

describe('media filter engine', () => {
  test.each(Object.entries(ENGINE_CASES))('%s', (case_name, [expected_media_ids, filters]) => {
    expect(list_passing_media_ids(filters), case_name).toEqual(expected_media_ids);
  });

  test('the default filters pass every subject, also one without titles and one without detail facts', () => {
    expect(list_passing_media_ids(create_default_media_filters())).toEqual(ALL_MEDIA_IDS);
  });
});
