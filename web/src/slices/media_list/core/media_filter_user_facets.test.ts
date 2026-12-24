import { test, expect, describe } from 'vitest';
import { type set_condition, SET_ACTION_INCLUDE, SET_ACTION_EXCLUDE, NUMBER_RANGE_MODE_OUTSIDE, NUMBER_RANGE_MODE_INSIDE } from '../../../kernel';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import type { media_filter_record } from './media_filter_record';
import { type range_bounds, type range_mode, make_subject, filters_with, list_media_ids_passing, range_choice, set_choice } from './media_filter_subject_test_support';
import { USER_STATUS_NOT_ON_LIST, UNSCORED_USER_SCORE } from './media_filter_constants';
import type { media_filter_subject } from './media_filter_subject';

type status_case = readonly [expected_ids: readonly number[], filter_action: set_condition['action'], chosen_statuses: readonly string[]];
type score_case = readonly [expected_ids: readonly number[], filter_mode: range_mode, filter_bounds: range_bounds, counts_missing: boolean];

// One list with six media: current 80, completed 90, completed without a score, dropped 40, planning without a score, and one media that is not on the list.
const MEDIA_CURRENT_ID = 1;
const MEDIA_COMPLETED_RATED_ID = 2;
const MEDIA_COMPLETED_UNRATED_ID = 3;
const MEDIA_DROPPED_ID = 4;
const MEDIA_PLANNING_ID = 5;
const MEDIA_NOT_LISTED_ID = 6;
const CURRENT_SCORE = 80;
const COMPLETED_SCORE = 90;
const DROPPED_SCORE = 40;
const NO_PROGRESS = 0;

const LISTED_IDS: readonly number[] = [MEDIA_CURRENT_ID, MEDIA_COMPLETED_RATED_ID, MEDIA_COMPLETED_UNRATED_ID, MEDIA_DROPPED_ID, MEDIA_PLANNING_ID];
const ALL_IDS: readonly number[] = [...LISTED_IDS, MEDIA_NOT_LISTED_ID];
const NO_IDS: readonly number[] = [];
const COMPLETED_IDS: readonly number[] = [MEDIA_COMPLETED_RATED_ID, MEDIA_COMPLETED_UNRATED_ID];
const RATED_COMPLETED_IDS: readonly number[] = [MEDIA_COMPLETED_RATED_ID];
const CURRENT_AND_PLANNING_IDS: readonly number[] = [MEDIA_CURRENT_ID, MEDIA_PLANNING_ID];
const NOT_LISTED_IDS: readonly number[] = [MEDIA_NOT_LISTED_ID];
const DROPPED_IDS: readonly number[] = [MEDIA_DROPPED_ID];
const DROPPED_AND_NOT_LISTED_IDS: readonly number[] = [MEDIA_DROPPED_ID, MEDIA_NOT_LISTED_ID];
const ALL_BUT_COMPLETED_IDS: readonly number[] = [MEDIA_CURRENT_ID, MEDIA_DROPPED_ID, MEDIA_PLANNING_ID, MEDIA_NOT_LISTED_ID];
const HIGH_SCORED_IDS: readonly number[] = [MEDIA_CURRENT_ID, MEDIA_COMPLETED_RATED_ID];
const HIGH_SCORED_AND_MISSING_IDS: readonly number[] = [MEDIA_CURRENT_ID, MEDIA_COMPLETED_RATED_ID, MEDIA_COMPLETED_UNRATED_ID, MEDIA_PLANNING_ID, MEDIA_NOT_LISTED_ID];
const DROPPED_AND_MISSING_IDS: readonly number[] = [MEDIA_COMPLETED_UNRATED_ID, MEDIA_DROPPED_ID, MEDIA_PLANNING_ID, MEDIA_NOT_LISTED_ID];
const MISSING_SCORE_IDS: readonly number[] = [MEDIA_COMPLETED_UNRATED_ID, MEDIA_PLANNING_ID, MEDIA_NOT_LISTED_ID];

const COMPLETED_STATUSES: readonly string[] = [USER_LIST_STATUSES.completed];
const CURRENT_AND_PLANNING_STATUSES: readonly string[] = [USER_LIST_STATUSES.current, USER_LIST_STATUSES.planning];
const NOT_LISTED_STATUSES: readonly string[] = [USER_STATUS_NOT_ON_LIST];
const DROPPED_AND_NOT_LISTED_STATUSES: readonly string[] = [USER_LIST_STATUSES.dropped, USER_STATUS_NOT_ON_LIST];
const PAUSED_STATUSES: readonly string[] = [USER_LIST_STATUSES.paused];
const NON_ACTIVE_STATUSES: readonly string[] = [USER_LIST_STATUSES.completed, USER_LIST_STATUSES.dropped, USER_STATUS_NOT_ON_LIST];

// No score on the fixture sits on a bound, so the inner and outer range edges do not matter here.
const MID_SCORE_BOUNDS: range_bounds = { lower_edge: 50, upper_edge: 100 };
const LOW_SCORE_BOUNDS: range_bounds = { lower_edge: 10, upper_edge: 60 };
const ZERO_SCORE_BOUNDS: range_bounds = { lower_edge: 0, upper_edge: 20 };
const WITH_MISSING_SCORES = true;
const WITHOUT_MISSING_SCORES = false;

function make_listed_subject(listed_media_id: number, list_status: user_list_entry_record['list_status'], listed_score: number): media_filter_subject {
  return make_subject({ media_id: listed_media_id }, null, { media_id: listed_media_id, list_status, score: listed_score, progress: NO_PROGRESS, progress_volumes: 0 });
}

const USER_FACET_SUBJECTS: readonly media_filter_subject[] = [
  make_listed_subject(MEDIA_CURRENT_ID, USER_LIST_STATUSES.current, CURRENT_SCORE),
  make_listed_subject(MEDIA_COMPLETED_RATED_ID, USER_LIST_STATUSES.completed, COMPLETED_SCORE),
  make_listed_subject(MEDIA_COMPLETED_UNRATED_ID, USER_LIST_STATUSES.completed, UNSCORED_USER_SCORE),
  make_listed_subject(MEDIA_DROPPED_ID, USER_LIST_STATUSES.dropped, DROPPED_SCORE),
  make_listed_subject(MEDIA_PLANNING_ID, USER_LIST_STATUSES.planning, UNSCORED_USER_SCORE),
  make_subject({ media_id: MEDIA_NOT_LISTED_ID }),
];

const STATUS_CASES: Readonly<Record<string, status_case>> = {
  include_completed_keeps_both_completed_entries: [COMPLETED_IDS, SET_ACTION_INCLUDE, COMPLETED_STATUSES],
  include_current_and_planning_keeps_those_two: [CURRENT_AND_PLANNING_IDS, SET_ACTION_INCLUDE, CURRENT_AND_PLANNING_STATUSES],
  include_not_on_list_keeps_only_the_unlisted_media: [NOT_LISTED_IDS, SET_ACTION_INCLUDE, NOT_LISTED_STATUSES],
  include_dropped_and_not_on_list_keeps_two: [DROPPED_AND_NOT_LISTED_IDS, SET_ACTION_INCLUDE, DROPPED_AND_NOT_LISTED_STATUSES],
  include_a_status_nobody_has_keeps_none: [NO_IDS, SET_ACTION_INCLUDE, PAUSED_STATUSES],
  exclude_completed_leaves_four_entries: [ALL_BUT_COMPLETED_IDS, SET_ACTION_EXCLUDE, COMPLETED_STATUSES],
  exclude_not_on_list_leaves_the_five_listed_entries: [LISTED_IDS, SET_ACTION_EXCLUDE, NOT_LISTED_STATUSES],
  exclude_completed_dropped_and_not_on_list_leaves_two: [CURRENT_AND_PLANNING_IDS, SET_ACTION_EXCLUDE, NON_ACTIVE_STATUSES],
  exclude_a_status_nobody_has_leaves_everything: [ALL_IDS, SET_ACTION_EXCLUDE, PAUSED_STATUSES],
};

const SCORE_CASES: Readonly<Record<string, score_case>> = {
  inside_the_mid_range_keeps_the_two_high_scores: [HIGH_SCORED_IDS, NUMBER_RANGE_MODE_INSIDE, MID_SCORE_BOUNDS, WITHOUT_MISSING_SCORES],
  inside_the_mid_range_with_missing_adds_unscored_and_unlisted: [HIGH_SCORED_AND_MISSING_IDS, NUMBER_RANGE_MODE_INSIDE, MID_SCORE_BOUNDS, WITH_MISSING_SCORES],
  outside_the_mid_range_keeps_only_the_dropped_entry: [DROPPED_IDS, NUMBER_RANGE_MODE_OUTSIDE, MID_SCORE_BOUNDS, WITHOUT_MISSING_SCORES],
  outside_the_mid_range_with_missing_adds_unscored_and_unlisted: [DROPPED_AND_MISSING_IDS, NUMBER_RANGE_MODE_OUTSIDE, MID_SCORE_BOUNDS, WITH_MISSING_SCORES],
  inside_the_low_range_keeps_only_the_dropped_entry: [DROPPED_IDS, NUMBER_RANGE_MODE_INSIDE, LOW_SCORE_BOUNDS, WITHOUT_MISSING_SCORES],
  outside_the_low_range_keeps_the_two_high_scores: [HIGH_SCORED_IDS, NUMBER_RANGE_MODE_OUTSIDE, LOW_SCORE_BOUNDS, WITHOUT_MISSING_SCORES],
  an_unscored_entry_is_not_a_zero_inside_a_zero_range: [NO_IDS, NUMBER_RANGE_MODE_INSIDE, ZERO_SCORE_BOUNDS, WITHOUT_MISSING_SCORES],
  a_zero_range_with_missing_passes_exactly_the_unscored_and_unlisted: [MISSING_SCORE_IDS, NUMBER_RANGE_MODE_INSIDE, ZERO_SCORE_BOUNDS, WITH_MISSING_SCORES],
};

function expect_user_facet_ids(media_filters: media_filter_record, expected_ids: readonly number[], case_name: string): void {
  expect(list_media_ids_passing(media_filters, USER_FACET_SUBJECTS), case_name).toEqual(expected_ids);
}

describe('user status filter', () => {
  test.each(Object.entries(STATUS_CASES))('%s', (status_case_name, [expected_ids, filter_action, chosen_statuses]) => {
    expect_user_facet_ids(filters_with({ user_status: set_choice(filter_action, chosen_statuses) }), expected_ids, status_case_name);
  });
});

describe('user score filter', () => {
  test.each(Object.entries(SCORE_CASES))('%s', (score_case_name, [expected_ids, filter_mode, filter_bounds, counts_missing]) => {
    expect_user_facet_ids(filters_with({ user_score: range_choice(filter_mode, filter_bounds, counts_missing) }), expected_ids, score_case_name);
  });
});

describe('user status and score together', () => {
  test('both conditions have to pass', () => {
    const both_conditions = filters_with({
      user_status: set_choice(SET_ACTION_INCLUDE, COMPLETED_STATUSES),
      user_score: range_choice(NUMBER_RANGE_MODE_INSIDE, MID_SCORE_BOUNDS, WITHOUT_MISSING_SCORES),
    });
    expect_user_facet_ids(both_conditions, RATED_COMPLETED_IDS, 'completed and scored inside the mid range');
  });

  test('conditions that are off pass every entry', () => {
    expect_user_facet_ids(filters_with({}), ALL_IDS, 'both user conditions off');
  });
});
