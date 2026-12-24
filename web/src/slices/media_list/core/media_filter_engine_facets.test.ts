import { describe, expect, test } from 'vitest';
import type { media_entry_record } from '../../catalog';
import {
  FILTER_CHOICE_ANY,
  MEDIA_RELATION_TYPE,
  MEDIA_RELEASE_STATUS,
  MEDIA_SEASON,
  NUMBER_RANGE_MODE_INSIDE,
  NUMBER_RANGE_MODE_OUTSIDE,
  SET_ACTION_EXCLUDE,
  SET_ACTION_INCLUDE,
  SET_MODE_ALL,
  UNRECOGNIZED_ENUM_VALUE,
  type number_condition,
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
  STUDIO_ROLE_ANY_CREDITED,
  STUDIO_ROLE_MAIN_ONLY,
} from './media_filter_constants';
import { create_media_filter_context } from './media_filter_context';
import type { media_filter_record } from './media_filter_record';
import type { media_filter_subject } from './media_filter_subject';
import { filters_with, list_media_ids_passing, make_subject, range_choice, REFERENCE_CLOCK_YEAR, set_choice, type range_bounds } from './media_filter_subject_test_support';

type facet_case_entry = readonly [expected_passing_ids: readonly number[], facet_filters: media_filter_record];
type fixture_tag = media_entry_record['tags'][number];
type fixture_studio = media_entry_record['studios'][number];
type fixture_relation = media_entry_record['relations'][number];

interface clock_month_case {
  readonly clock_month: number;
  readonly expected_season_index: number;
}

// Tag and tag category fixture: one entry with both tags, one whose tag ranks low, one with the other tag at a high rank, one without tags.
const TAG_BOTH_ID = 1;
const TAG_LOW_RANK_ID = 2;
const TAG_OTHER_NAME_ID = 3;
const TAG_NONE_ID = 4;
const TAG_NAME_FIRST = 'fixture tag first';
const TAG_NAME_SECOND = 'fixture tag second';
const TAG_CATEGORY_FIRST = 'fixture category first';
const TAG_CATEGORY_SECOND = 'fixture category second';
const FIRST_TAG_STRONG: fixture_tag = { name: TAG_NAME_FIRST, rank: 90, category: TAG_CATEGORY_FIRST };
const FIRST_TAG_WEAK: fixture_tag = { ...FIRST_TAG_STRONG, rank: 30 };
const SECOND_TAG_WEAK: fixture_tag = { name: TAG_NAME_SECOND, rank: 40, category: TAG_CATEGORY_SECOND };
const SECOND_TAG_STRONG: fixture_tag = { ...SECOND_TAG_WEAK, rank: 70 };
const FIRST_TAG_NAMES: readonly string[] = [TAG_NAME_FIRST];
const SECOND_TAG_NAMES: readonly string[] = [TAG_NAME_SECOND];
const FIRST_TAG_CATEGORIES: readonly string[] = [TAG_CATEGORY_FIRST];
const SECOND_TAG_CATEGORIES: readonly string[] = [TAG_CATEGORY_SECOND];
const ALL_TAG_IDS: readonly number[] = [TAG_BOTH_ID, TAG_LOW_RANK_ID, TAG_OTHER_NAME_ID, TAG_NONE_ID];
const TAG_IDS_EXCEPT_BOTH: readonly number[] = [TAG_LOW_RANK_ID, TAG_OTHER_NAME_ID, TAG_NONE_ID];
const BOUNDS_50_TO_100: range_bounds = { lower_edge: 50, upper_edge: 100 };
const RANK_INSIDE_50_TO_100 = range_choice(NUMBER_RANGE_MODE_INSIDE, BOUNDS_50_TO_100);
const RANK_OUTSIDE_50_TO_100 = range_choice(NUMBER_RANGE_MODE_OUTSIDE, BOUNDS_50_TO_100);

const TAG_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: TAG_BOTH_ID, tags: [FIRST_TAG_STRONG, SECOND_TAG_WEAK] }),
  make_subject({ media_id: TAG_LOW_RANK_ID, tags: [FIRST_TAG_WEAK] }),
  make_subject({ media_id: TAG_OTHER_NAME_ID, tags: [SECOND_TAG_STRONG] }),
  make_subject({ media_id: TAG_NONE_ID }),
];

// Studio fixture: alpha mains and beta supports, beta alone as main, alpha alone as support, no studios.
const STUDIO_BOTH_ID = 1;
const STUDIO_BETA_MAIN_ID = 2;
const STUDIO_ALPHA_SUPPORT_ID = 3;
const STUDIO_NONE_ID = 4;
const STUDIO_NAME_ALPHA = 'fixture studio alpha';
const STUDIO_NAME_BETA = 'fixture studio beta';
const ALPHA_MAIN_STUDIO: fixture_studio = { name: STUDIO_NAME_ALPHA, is_main: true, is_animation_studio: true };
const ALPHA_SUPPORT_STUDIO: fixture_studio = { ...ALPHA_MAIN_STUDIO, is_main: false };
const BETA_MAIN_STUDIO: fixture_studio = { name: STUDIO_NAME_BETA, is_main: true, is_animation_studio: true };
const BETA_SUPPORT_STUDIO: fixture_studio = { ...BETA_MAIN_STUDIO, is_main: false };
const ALPHA_STUDIO_NAMES: readonly string[] = [STUDIO_NAME_ALPHA];
const BETA_STUDIO_NAMES: readonly string[] = [STUDIO_NAME_BETA];

const STUDIO_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: STUDIO_BOTH_ID, studios: [ALPHA_MAIN_STUDIO, BETA_SUPPORT_STUDIO] }),
  make_subject({ media_id: STUDIO_BETA_MAIN_ID, studios: [BETA_MAIN_STUDIO] }),
  make_subject({ media_id: STUDIO_ALPHA_SUPPORT_ID, studios: [ALPHA_SUPPORT_STUDIO] }),
  make_subject({ media_id: STUDIO_NONE_ID }),
];

function filters_for_tags(tag_action: set_condition['action'], tag_names: readonly string[], rank_condition: number_condition): media_filter_record {
  return filters_with({ tags: set_choice(tag_action, tag_names), tag_rank: rank_condition });
}

function filters_for_tag_categories(category_action: set_condition['action'], category_names: readonly string[], rank_limits: number_condition): media_filter_record {
  return filters_with({ tag_categories: set_choice(category_action, category_names), tag_rank: rank_limits });
}

function filters_for_studios(credit_scope: media_filter_record['studio_role'], studio_action: set_condition['action'], studio_names: readonly string[]): media_filter_record {
  return filters_with({ studio_role: credit_scope, studios: set_choice(studio_action, studio_names) });
}

function register_facet_cases(group_name: string, group_subjects: readonly media_filter_subject[], group_cases: Readonly<Record<string, facet_case_entry>>): void {
  describe(group_name, () => {
    test.each(Object.entries(group_cases))('%s', (facet_case_name, [expected_passing_ids, facet_filters]) => {
      const passing_media_ids = list_media_ids_passing(facet_filters, group_subjects);
      expect(passing_media_ids, facet_case_name).toEqual(expected_passing_ids);
    });
  });
}

// Only the tags whose rank passes the rank range count, in the include and in the exclude.
const TAG_CASES: Readonly<Record<string, facet_case_entry>> = {
  include_second_tag_with_rank_inside_50_to_100: [[TAG_OTHER_NAME_ID], filters_for_tags(SET_ACTION_INCLUDE, SECOND_TAG_NAMES, RANK_INSIDE_50_TO_100)],
  include_first_tag_with_rank_outside_50_to_100: [[TAG_LOW_RANK_ID], filters_for_tags(SET_ACTION_INCLUDE, FIRST_TAG_NAMES, RANK_OUTSIDE_50_TO_100)],
  exclude_first_tag_with_rank_inside_50_to_100_keeps_the_entry_whose_tag_ranks_low: [TAG_IDS_EXCEPT_BOTH, filters_for_tags(SET_ACTION_EXCLUDE, FIRST_TAG_NAMES, RANK_INSIDE_50_TO_100)],
  exclude_second_tag_with_rank_outside_50_to_100_keeps_the_entry_whose_tag_ranks_high: [TAG_IDS_EXCEPT_BOTH, filters_for_tags(SET_ACTION_EXCLUDE, SECOND_TAG_NAMES, RANK_OUTSIDE_50_TO_100)],
  include_first_tag_without_a_rank_range_counts_every_rank: [[TAG_BOTH_ID, TAG_LOW_RANK_ID], filters_with({ tags: set_choice(SET_ACTION_INCLUDE, FIRST_TAG_NAMES) })],
  a_rank_range_without_a_tag_choice_filters_nothing: [ALL_TAG_IDS, filters_with({ tag_rank: RANK_INSIDE_50_TO_100 })],
};

const TAG_CATEGORY_CASES: Readonly<Record<string, facet_case_entry>> = {
  include_second_category_with_rank_inside_50_to_100: [[TAG_OTHER_NAME_ID], filters_for_tag_categories(SET_ACTION_INCLUDE, SECOND_TAG_CATEGORIES, RANK_INSIDE_50_TO_100)],
  include_first_category_with_rank_outside_50_to_100: [[TAG_LOW_RANK_ID], filters_for_tag_categories(SET_ACTION_INCLUDE, FIRST_TAG_CATEGORIES, RANK_OUTSIDE_50_TO_100)],
  exclude_first_category_with_rank_inside_50_to_100_keeps_the_entry_whose_tag_ranks_low: [TAG_IDS_EXCEPT_BOTH, filters_for_tag_categories(SET_ACTION_EXCLUDE, FIRST_TAG_CATEGORIES, RANK_INSIDE_50_TO_100)],
  include_second_category_without_a_rank_range: [[TAG_BOTH_ID, TAG_OTHER_NAME_ID], filters_with({ tag_categories: set_choice(SET_ACTION_INCLUDE, SECOND_TAG_CATEGORIES) })],
};

// The studio role decides whether a supporting credit counts.
const STUDIO_CASES: Readonly<Record<string, facet_case_entry>> = {
  main_only_include_beta_skips_the_entry_where_beta_only_supports: [[STUDIO_BETA_MAIN_ID], filters_for_studios(STUDIO_ROLE_MAIN_ONLY, SET_ACTION_INCLUDE, BETA_STUDIO_NAMES)],
  any_credited_include_beta_counts_a_supporting_credit: [[STUDIO_BOTH_ID, STUDIO_BETA_MAIN_ID], filters_for_studios(STUDIO_ROLE_ANY_CREDITED, SET_ACTION_INCLUDE, BETA_STUDIO_NAMES)],
  main_only_include_alpha_skips_the_entry_where_alpha_only_supports: [[STUDIO_BOTH_ID], filters_for_studios(STUDIO_ROLE_MAIN_ONLY, SET_ACTION_INCLUDE, ALPHA_STUDIO_NAMES)],
  any_credited_include_alpha_counts_a_supporting_credit: [[STUDIO_BOTH_ID, STUDIO_ALPHA_SUPPORT_ID], filters_for_studios(STUDIO_ROLE_ANY_CREDITED, SET_ACTION_INCLUDE, ALPHA_STUDIO_NAMES)],
  main_only_exclude_alpha_keeps_the_entry_where_alpha_only_supports: [[STUDIO_BETA_MAIN_ID, STUDIO_ALPHA_SUPPORT_ID, STUDIO_NONE_ID], filters_for_studios(STUDIO_ROLE_MAIN_ONLY, SET_ACTION_EXCLUDE, ALPHA_STUDIO_NAMES)],
  any_credited_exclude_alpha_drops_a_supporting_credit_too: [[STUDIO_BETA_MAIN_ID, STUDIO_NONE_ID], filters_for_studios(STUDIO_ROLE_ANY_CREDITED, SET_ACTION_EXCLUDE, ALPHA_STUDIO_NAMES)],
};

// Relation fixture: a sequel and a prequel, a sequel only, an adaptation only, no relations.
const RELATION_SEQUEL_AND_PREQUEL_ID = 1;
const RELATION_SEQUEL_ONLY_ID = 2;
const RELATION_ADAPTATION_ONLY_ID = 3;
const RELATION_NONE_ID = 4;
const SEQUEL_RELATION: fixture_relation = { relation_type: MEDIA_RELATION_TYPE.sequel, related_media_id: 101 };
const PREQUEL_RELATION: fixture_relation = { relation_type: MEDIA_RELATION_TYPE.prequel, related_media_id: 102 };
const ADAPTATION_RELATION: fixture_relation = { relation_type: MEDIA_RELATION_TYPE.adaptation, related_media_id: 103 };
const SEQUEL_TYPES: readonly string[] = [MEDIA_RELATION_TYPE.sequel];
const SEQUEL_AND_PREQUEL_TYPES: readonly string[] = [MEDIA_RELATION_TYPE.sequel, MEDIA_RELATION_TYPE.prequel];
const PREQUEL_AND_ADAPTATION_TYPES: readonly string[] = [MEDIA_RELATION_TYPE.prequel, MEDIA_RELATION_TYPE.adaptation];

const RELATION_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: RELATION_SEQUEL_AND_PREQUEL_ID, relations: [SEQUEL_RELATION, PREQUEL_RELATION] }),
  make_subject({ media_id: RELATION_SEQUEL_ONLY_ID, relations: [SEQUEL_RELATION] }),
  make_subject({ media_id: RELATION_ADAPTATION_ONLY_ID, relations: [ADAPTATION_RELATION] }),
  make_subject({ media_id: RELATION_NONE_ID }),
];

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

function filters_for_relations(relation_action: set_condition['action'], relation_mode: set_condition['mode'], relation_types: readonly string[]): media_filter_record {
  return filters_with({ relation_types: set_choice(relation_action, relation_types, relation_mode) });
}

function filters_for_relative_seasons(season_action: set_condition['action'], season_mode: set_condition['mode'], season_choices: readonly string[]): media_filter_record {
  return filters_with({ relative_seasons: set_choice(season_action, season_choices, season_mode) });
}

function reference_season_index_for(clock_month: number): number {
  return create_media_filter_context({ year: REFERENCE_CLOCK_YEAR, month: clock_month }).reference_season_index;
}

const RELATION_CASES: Readonly<Record<string, facet_case_entry>> = {
  include_any_of_sequel_and_prequel: [[RELATION_SEQUEL_AND_PREQUEL_ID, RELATION_SEQUEL_ONLY_ID], filters_for_relations(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, SEQUEL_AND_PREQUEL_TYPES)],
  include_all_of_sequel_and_prequel_needs_both_relations: [[RELATION_SEQUEL_AND_PREQUEL_ID], filters_for_relations(SET_ACTION_INCLUDE, SET_MODE_ALL, SEQUEL_AND_PREQUEL_TYPES)],
  include_any_of_prequel_and_adaptation: [[RELATION_SEQUEL_AND_PREQUEL_ID, RELATION_ADAPTATION_ONLY_ID], filters_for_relations(SET_ACTION_INCLUDE, FILTER_CHOICE_ANY, PREQUEL_AND_ADAPTATION_TYPES)],
  exclude_sequel_keeps_the_entries_without_a_sequel: [[RELATION_ADAPTATION_ONLY_ID, RELATION_NONE_ID], filters_for_relations(SET_ACTION_EXCLUDE, FILTER_CHOICE_ANY, SEQUEL_TYPES)],
};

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

register_facet_cases('tag facet with the tag rank range', TAG_SUBJECTS, TAG_CASES);
register_facet_cases('tag category facet with the tag rank range', TAG_SUBJECTS, TAG_CATEGORY_CASES);
register_facet_cases('studio facet with the studio role', STUDIO_SUBJECTS, STUDIO_CASES);
register_facet_cases('relation type facet', RELATION_SUBJECTS, RELATION_CASES);
register_facet_cases('relative season facet', SEASON_SUBJECTS, SEASON_CASES);
