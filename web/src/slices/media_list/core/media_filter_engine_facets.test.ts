import { describe, expect, test } from 'vitest';
import type { media_entry_record } from '../../catalog';
import {
  FILTER_CHOICE_ANY,
  NUMBER_RANGE_MODE_INSIDE,
  MEDIA_RELEASE_STATUS,
  MEDIA_SEASON,
  SET_ACTION_EXCLUDE,
  SET_ACTION_INCLUDE,
  SET_MODE_ALL,
  UNRECOGNIZED_ENUM_VALUE,
  type set_condition,
} from '../../../kernel';
import {
  RELATIVE_SEASON_PAST,
  RELATIVE_SEASON_FUTURE,
  RELATIVE_SEASON_ONGOING,
  RELATIVE_SEASON_CURRENT,
  RELATIVE_SEASON_NEXT,
  RELATIVE_SEASON_PREVIOUS,
  RELATIVE_SEASONS,
} from './media_filter_constants';
import { create_media_filter_context } from './media_filter_context';
import type { media_filter_record } from './media_filter_record';
import type { media_filter_subject } from './media_filter_subject';
import { type range_bounds, filters_with, list_media_ids_passing, make_subject, range_choice, REFERENCE_CLOCK_YEAR, set_choice, make_anime_and_manga, TYPED_ANIME_ID, TYPED_MANGA_ID } from './media_filter_subject_test_support';

type facet_case_entry = readonly [expected_passing_ids: readonly number[], facet_filters: media_filter_record];
type fixture_tag = media_entry_record['tags'][number];
type fixture_studio = media_entry_record['studios'][number];

interface clock_month_case {
  readonly clock_month: number;
  readonly expected_season_index: number;
}

// Tag fixture: one entry with both tags, one with the first tag, one with the other tag, one without tags.
const TAG_BOTH_ID = 1;
const TAG_FIRST_ONLY_ID = 2;
const TAG_OTHER_NAME_ID = 3;
const TAG_NONE_ID = 4;
const TAG_NAME_FIRST = 'fixture tag first';
const TAG_NAME_SECOND = 'fixture tag second';
const TAG_CATEGORY = 'fixture category';
const FIRST_TAG: fixture_tag = { name: TAG_NAME_FIRST, rank: 90, category: TAG_CATEGORY };
const SECOND_TAG: fixture_tag = { ...FIRST_TAG, name: TAG_NAME_SECOND };
const FIRST_TAG_NAMES: readonly string[] = [TAG_NAME_FIRST];
const SECOND_TAG_NAMES: readonly string[] = [TAG_NAME_SECOND];

const TAG_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: TAG_BOTH_ID, tags: [FIRST_TAG, SECOND_TAG] }),
  make_subject({ media_id: TAG_FIRST_ONLY_ID, tags: [FIRST_TAG] }),
  make_subject({ media_id: TAG_OTHER_NAME_ID, tags: [SECOND_TAG] }),
  make_subject({ media_id: TAG_NONE_ID }),
];

// Studio fixture: alpha mains and beta is credited, beta alone as main, alpha alone as credited, no studios.
const STUDIO_BOTH_ID = 1;
const STUDIO_BETA_MAIN_ID = 2;
const STUDIO_ALPHA_CREDITED_ID = 3;
const STUDIO_NONE_ID = 4;
const STUDIO_NAME_ALPHA = 'fixture studio alpha';
const STUDIO_NAME_BETA = 'fixture studio beta';
const ALPHA_MAIN_STUDIO: fixture_studio = { name: STUDIO_NAME_ALPHA, is_main: true, is_animation_studio: true };
const ALPHA_CREDITED_STUDIO: fixture_studio = { ...ALPHA_MAIN_STUDIO, is_main: false };
const BETA_MAIN_STUDIO: fixture_studio = { name: STUDIO_NAME_BETA, is_main: true, is_animation_studio: true };
const BETA_CREDITED_STUDIO: fixture_studio = { ...BETA_MAIN_STUDIO, is_main: false };
const ALPHA_STUDIO_NAMES: readonly string[] = [STUDIO_NAME_ALPHA];
const BETA_STUDIO_NAMES: readonly string[] = [STUDIO_NAME_BETA];

const STUDIO_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: STUDIO_BOTH_ID, studios: [ALPHA_MAIN_STUDIO, BETA_CREDITED_STUDIO] }),
  make_subject({ media_id: STUDIO_BETA_MAIN_ID, studios: [BETA_MAIN_STUDIO] }),
  make_subject({ media_id: STUDIO_ALPHA_CREDITED_ID, studios: [ALPHA_CREDITED_STUDIO] }),
  make_subject({ media_id: STUDIO_NONE_ID }),
];

function filters_for_tags(tag_action: set_condition['action'], tag_names: readonly string[]): media_filter_record {
  return filters_with({ tags: set_choice(tag_action, tag_names) });
}

function filters_for_studios(field_name: 'main_studios' | 'credited_studios', studio_action: set_condition['action'], studio_names: readonly string[]): media_filter_record {
  return filters_with({ [field_name]: set_choice(studio_action, studio_names) });
}

function register_facet_cases(group_name: string, group_subjects: readonly media_filter_subject[], group_cases: Readonly<Record<string, facet_case_entry>>): void {
  describe(group_name, () => {
    test.each(Object.entries(group_cases))('%s', (facet_case_name, [expected_passing_ids, facet_filters]) => {
      const passing_media_ids = list_media_ids_passing(facet_filters, group_subjects);
      expect(passing_media_ids, facet_case_name).toEqual(expected_passing_ids);
    });
  });
}

const TAG_CASES: Readonly<Record<string, facet_case_entry>> = {
  include_first_tag: [[TAG_BOTH_ID, TAG_FIRST_ONLY_ID], filters_for_tags(SET_ACTION_INCLUDE, FIRST_TAG_NAMES)],
  include_second_tag: [[TAG_BOTH_ID, TAG_OTHER_NAME_ID], filters_for_tags(SET_ACTION_INCLUDE, SECOND_TAG_NAMES)],
  exclude_first_tag: [[TAG_OTHER_NAME_ID, TAG_NONE_ID], filters_for_tags(SET_ACTION_EXCLUDE, FIRST_TAG_NAMES)],
  exclude_second_tag: [[TAG_FIRST_ONLY_ID, TAG_NONE_ID], filters_for_tags(SET_ACTION_EXCLUDE, SECOND_TAG_NAMES)],
};

// Main Studios reads only main studios and Credited Studios reads only the others.
const STUDIO_CASES: Readonly<Record<string, facet_case_entry>> = {
  main_include_beta: [[STUDIO_BETA_MAIN_ID], filters_for_studios('main_studios', SET_ACTION_INCLUDE, BETA_STUDIO_NAMES)],
  credited_include_beta: [[STUDIO_BOTH_ID], filters_for_studios('credited_studios', SET_ACTION_INCLUDE, BETA_STUDIO_NAMES)],
  main_include_alpha: [[STUDIO_BOTH_ID], filters_for_studios('main_studios', SET_ACTION_INCLUDE, ALPHA_STUDIO_NAMES)],
  credited_include_alpha: [[STUDIO_ALPHA_CREDITED_ID], filters_for_studios('credited_studios', SET_ACTION_INCLUDE, ALPHA_STUDIO_NAMES)],
  main_exclude_alpha: [[STUDIO_BETA_MAIN_ID, STUDIO_ALPHA_CREDITED_ID, STUDIO_NONE_ID], filters_for_studios('main_studios', SET_ACTION_EXCLUDE, ALPHA_STUDIO_NAMES)],
  credited_exclude_alpha: [[STUDIO_BOTH_ID, STUDIO_BETA_MAIN_ID, STUDIO_NONE_ID], filters_for_studios('credited_studios', SET_ACTION_EXCLUDE, ALPHA_STUDIO_NAMES)],
};

// Season fixture against the spring 2026 clock: ids 1 to 8 have a season the filter can place, ids 9 to 11 do not.
const SEASON_ID_CURRENT = 1;
const SEASON_ID_NEXT = 2;
const SEASON_ID_FAR_FUTURE = 3;
const SEASON_ID_PREVIOUS_FINISHED = 4;
const SEASON_ID_PREVIOUS_RELEASING = 5;
const SEASON_ID_OLD_RELEASING = 6;
const SEASON_ID_OLD_FINISHED = 7;
const SEASON_ID_OLD_NOT_YET_RELEASED = 8;
const SEASON_ID_NO_SEASON = 9;
const SEASON_ID_NO_SEASON_YEAR = 10;
const SEASON_ID_UNRECOGNIZED = 11;
const YEAR_AFTER_CLOCK_YEAR = 2027;
const YEAR_BEFORE_CLOCK_YEAR = 2025;
const SEASON_IDS_PAST: readonly number[] = [SEASON_ID_PREVIOUS_FINISHED, SEASON_ID_PREVIOUS_RELEASING, SEASON_ID_OLD_RELEASING, SEASON_ID_OLD_FINISHED, SEASON_ID_OLD_NOT_YET_RELEASED];
const SEASON_IDS_FROM_CURRENT_ON: readonly number[] = [SEASON_ID_CURRENT, SEASON_ID_NEXT, SEASON_ID_FAR_FUTURE];
const SEASON_IDS_WITHOUT_PLACE: readonly number[] = [SEASON_ID_NO_SEASON, SEASON_ID_NO_SEASON_YEAR, SEASON_ID_UNRECOGNIZED];
const SEASON_IDS_PLACED: readonly number[] = [...SEASON_IDS_FROM_CURRENT_ON, ...SEASON_IDS_PAST];
const SEASON_IDS_EXCEPT_CURRENT: readonly number[] = [SEASON_ID_NEXT, SEASON_ID_FAR_FUTURE, ...SEASON_IDS_PAST, ...SEASON_IDS_WITHOUT_PLACE];
const SEASON_IDS_EXCEPT_PAST: readonly number[] = [...SEASON_IDS_FROM_CURRENT_ON, ...SEASON_IDS_WITHOUT_PLACE];
const CURRENT_SEASON_CHOICE: readonly string[] = [RELATIVE_SEASON_CURRENT];
const NEXT_SEASON_CHOICE: readonly string[] = [RELATIVE_SEASON_NEXT];
const PREVIOUS_SEASON_CHOICE: readonly string[] = [RELATIVE_SEASON_PREVIOUS];
const FUTURE_SEASONS_CHOICE: readonly string[] = [RELATIVE_SEASON_FUTURE];
const PAST_SEASONS_CHOICE: readonly string[] = [RELATIVE_SEASON_PAST];
const ONGOING_SEASONS_CHOICE: readonly string[] = [RELATIVE_SEASON_ONGOING];
const NEXT_AND_FUTURE_CHOICES: readonly string[] = [RELATIVE_SEASON_NEXT, RELATIVE_SEASON_FUTURE];
const PREVIOUS_AND_ONGOING_CHOICES: readonly string[] = [RELATIVE_SEASON_PREVIOUS, RELATIVE_SEASON_ONGOING];

function make_seasonal_subject(
  media_id: number,
  season: media_entry_record['season'],
  season_year: media_entry_record['season_year'],
  release_status: media_entry_record['release_status'],
): media_filter_subject {
  return make_subject({ media_id, season, season_year, release_status });
}

const SEASON_SUBJECTS: readonly media_filter_subject[] = [
  make_seasonal_subject(SEASON_ID_CURRENT, MEDIA_SEASON.spring, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.finished),
  make_seasonal_subject(SEASON_ID_NEXT, MEDIA_SEASON.summer, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.not_yet_released),
  make_seasonal_subject(SEASON_ID_FAR_FUTURE, MEDIA_SEASON.winter, YEAR_AFTER_CLOCK_YEAR, MEDIA_RELEASE_STATUS.not_yet_released),
  make_seasonal_subject(SEASON_ID_PREVIOUS_FINISHED, MEDIA_SEASON.winter, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.finished),
  make_seasonal_subject(SEASON_ID_PREVIOUS_RELEASING, MEDIA_SEASON.winter, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.releasing),
  make_seasonal_subject(SEASON_ID_OLD_RELEASING, MEDIA_SEASON.fall, YEAR_BEFORE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.releasing),
  make_seasonal_subject(SEASON_ID_OLD_FINISHED, MEDIA_SEASON.fall, YEAR_BEFORE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.finished),
  make_seasonal_subject(SEASON_ID_OLD_NOT_YET_RELEASED, MEDIA_SEASON.fall, YEAR_BEFORE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.not_yet_released),
  make_seasonal_subject(SEASON_ID_NO_SEASON, null, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.finished),
  make_seasonal_subject(SEASON_ID_NO_SEASON_YEAR, MEDIA_SEASON.spring, null, MEDIA_RELEASE_STATUS.finished),
  make_seasonal_subject(SEASON_ID_UNRECOGNIZED, UNRECOGNIZED_ENUM_VALUE, REFERENCE_CLOCK_YEAR, MEDIA_RELEASE_STATUS.finished),
];

// The clock month picks the reference season: three months per season from January, counted as 2026 * 4 + the season position.
const SEASON_INDEX_WINTER_2026 = 8104;
const SEASON_INDEX_SPRING_2026 = 8105;
const SEASON_INDEX_SUMMER_2026 = 8106;
const SEASON_INDEX_FALL_2026 = 8107;
const MONTH_BEFORE_JANUARY = 0;
const MONTH_AFTER_DECEMBER = 13;
const REJECTED_CLOCK_MONTHS: readonly number[] = [MONTH_BEFORE_JANUARY, MONTH_AFTER_DECEMBER];

const CLOCK_MONTH_CASES: Readonly<Record<string, clock_month_case>> = {
  january_starts_winter: { clock_month: 1, expected_season_index: SEASON_INDEX_WINTER_2026 },
  march_is_still_winter: { clock_month: 3, expected_season_index: SEASON_INDEX_WINTER_2026 },
  april_starts_spring: { clock_month: 4, expected_season_index: SEASON_INDEX_SPRING_2026 },
  june_is_still_spring: { clock_month: 6, expected_season_index: SEASON_INDEX_SPRING_2026 },
  july_starts_summer: { clock_month: 7, expected_season_index: SEASON_INDEX_SUMMER_2026 },
  september_is_still_summer: { clock_month: 9, expected_season_index: SEASON_INDEX_SUMMER_2026 },
  october_starts_fall: { clock_month: 10, expected_season_index: SEASON_INDEX_FALL_2026 },
  december_is_still_fall: { clock_month: 12, expected_season_index: SEASON_INDEX_FALL_2026 },
};

function filters_for_relative_seasons(season_action: set_condition['action'], season_mode: set_condition['mode'], season_choices: readonly string[]): media_filter_record {
  return filters_with({ relative_seasons: set_choice(season_action, season_choices, season_mode) });
}

function reference_season_index_for(clock_month: number): number {
  return create_media_filter_context({ year: REFERENCE_CLOCK_YEAR, month: clock_month }).reference_season_index;
}

// Next also counts as future and previous also as past; ongoing is the current season plus earlier seasons still releasing or not yet released. A null season never matches an include.
const SEASON_CASES: Readonly<Record<string, facet_case_entry>> = {
  include_current_season: [[SEASON_ID_CURRENT], filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, CURRENT_SEASON_CHOICE)],
  include_next_season: [[SEASON_ID_NEXT], filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, NEXT_SEASON_CHOICE)],
  include_previous_season: [[SEASON_ID_PREVIOUS_FINISHED, SEASON_ID_PREVIOUS_RELEASING], filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, PREVIOUS_SEASON_CHOICE)],
  include_future_seasons_counts_the_next_season_too: [[SEASON_ID_NEXT, SEASON_ID_FAR_FUTURE], filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, FUTURE_SEASONS_CHOICE)],
  include_past_seasons_counts_the_previous_season_too: [SEASON_IDS_PAST, filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, PAST_SEASONS_CHOICE)],
  include_ongoing_seasons_adds_earlier_seasons_that_are_not_finished: [
    [SEASON_ID_CURRENT, SEASON_ID_PREVIOUS_RELEASING, SEASON_ID_OLD_RELEASING, SEASON_ID_OLD_NOT_YET_RELEASED],
    filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, ONGOING_SEASONS_CHOICE),
  ],
  include_all_of_next_and_future_matches_only_the_next_season: [[SEASON_ID_NEXT], filters_for_relative_seasons(SET_ACTION_INCLUDE, SET_MODE_ALL, NEXT_AND_FUTURE_CHOICES)],
  include_all_of_previous_and_ongoing_matches_only_the_previous_season_still_releasing: [[SEASON_ID_PREVIOUS_RELEASING], filters_for_relative_seasons(SET_ACTION_INCLUDE, SET_MODE_ALL, PREVIOUS_AND_ONGOING_CHOICES)],
  include_any_of_every_relative_season_skips_the_entries_without_a_place: [SEASON_IDS_PLACED, filters_for_relative_seasons(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, RELATIVE_SEASONS)],
  exclude_current_season_keeps_the_entries_without_a_place: [SEASON_IDS_EXCEPT_CURRENT, filters_for_relative_seasons(SET_ACTION_EXCLUDE, FILTER_CHOICE_ANY, CURRENT_SEASON_CHOICE)],
  exclude_past_seasons_keeps_the_entries_without_a_place: [SEASON_IDS_EXCEPT_PAST, filters_for_relative_seasons(SET_ACTION_EXCLUDE, FILTER_CHOICE_ANY, PAST_SEASONS_CHOICE)],
};

describe('clock month to reference season', () => {
  test.each(Object.entries(CLOCK_MONTH_CASES))('%s', (month_case_name, { clock_month, expected_season_index }) => {
    expect(reference_season_index_for(clock_month), month_case_name).toBe(expected_season_index);
  });
  test.each(REJECTED_CLOCK_MONTHS)('month %i is rejected', (rejected_month) => {
    expect(() => reference_season_index_for(rejected_month)).toThrow();
  });
});

register_facet_cases('tag facet', TAG_SUBJECTS, TAG_CASES);
register_facet_cases('main and credited studio facets', STUDIO_SUBJECTS, STUDIO_CASES);
register_facet_cases('relative season facet', SEASON_SUBJECTS, SEASON_CASES);

describe('the model result conditions', () => {
  const SCORED_ID = 1;
  const UNSCORED_ID = 2;
  const PREDICTED = 8;
  const ADJUSTED = 4;
  const scored_and_unscored = [
    make_subject({ media_id: SCORED_ID }, null, null, { predicted_score: PREDICTED, adjusted_score: ADJUSTED }),
    make_subject({ media_id: UNSCORED_ID }),
  ];
  const at_least_predicted = range_choice(NUMBER_RANGE_MODE_INSIDE, { lower_edge: PREDICTED, upper_edge: PREDICTED });

  test.each([
    ['score', filters_with({ score: at_least_predicted }), [SCORED_ID]],
    ['adjusted score', filters_with({ adjusted_score: at_least_predicted }), []],
  ])('reads the %s and leaves out a media without a result', (case_name, filters, kept_ids) => {
    expect(list_media_ids_passing(filters, scored_and_unscored), case_name).toEqual(kept_ids);
  });
});

const TYPED_COUNT = 12;
const UNREACHED_BOUNDS: range_bounds = { lower_edge: 100, upper_edge: 200 };
const UNREACHED_CHOICE = range_choice(NUMBER_RANGE_MODE_INSIDE, UNREACHED_BOUNDS);

register_facet_cases('a number only one media type has hides nothing of the other type', make_anime_and_manga(TYPED_COUNT), {
  episodes_keep_manga: [[TYPED_MANGA_ID], filters_with({ episodes: UNREACHED_CHOICE })],
  duration_keeps_manga: [[TYPED_MANGA_ID], filters_with({ duration: UNREACHED_CHOICE })],
  chapters_keep_anime: [[TYPED_ANIME_ID], filters_with({ chapters: UNREACHED_CHOICE })],
  volumes_keep_anime: [[TYPED_ANIME_ID], filters_with({ volumes: UNREACHED_CHOICE })],
});
