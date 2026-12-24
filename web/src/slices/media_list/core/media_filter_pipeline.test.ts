import { describe, expect, test } from 'vitest';
import { SET_ACTION_INCLUDE } from '../../../kernel';
import { HIDDEN_MEDIA_MODE_HIDE_HIDDEN, HIDDEN_MEDIA_MODE_SHOW_ALL, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN } from './media_filter_constants';
import { create_default_media_filters } from './media_filter_defaults';
import type { media_filter_subject } from './media_filter_subject';
import { create_hidden_media_view, type hidden_media_mode } from './media_filter_hidden';
import { select_media_list_subjects } from './media_filter_pipeline';
import type { media_filter_record } from './media_filter_record';
import { filters_with, list_media_ids_of, make_subject, REFERENCE_CONTEXT, set_choice } from './media_filter_subject_test_support';

type pipeline_case = readonly [expected_shown_ids: readonly number[], active_filters: media_filter_record, hidden_mode_choice: hidden_media_mode, hidden_id_list: readonly number[]];

// Eight entries. Action holds alpha, beta, delta, zeta and theta. The first category hides beta and eta; the second hides delta, zeta, theta and one id the catalog dropped.
const ENTRY_ALPHA_ID = 1;
const ENTRY_BETA_ID = 2;
const ENTRY_GAMMA_ID = 3;
const ENTRY_DELTA_ID = 4;
const ENTRY_EPSILON_ID = 5;
const ENTRY_ZETA_ID = 6;
const ENTRY_ETA_ID = 7;
const ENTRY_THETA_ID = 8;
const ENTRY_DROPPED_FROM_CATALOG_ID = 99;
const GENRE_ACTION = 'Action';
const GENRE_COMEDY = 'Comedy';
const GENRE_DRAMA = 'Drama';

const PIPELINE_SUBJECTS: readonly media_filter_subject[] = [
  make_subject({ media_id: ENTRY_ALPHA_ID, genres: [GENRE_ACTION] }),
  make_subject({ media_id: ENTRY_BETA_ID, genres: [GENRE_ACTION, GENRE_COMEDY] }),
  make_subject({ media_id: ENTRY_GAMMA_ID, genres: [GENRE_COMEDY] }),
  make_subject({ media_id: ENTRY_DELTA_ID, genres: [GENRE_ACTION] }),
  make_subject({ media_id: ENTRY_EPSILON_ID, genres: [GENRE_DRAMA] }),
  make_subject({ media_id: ENTRY_ZETA_ID, genres: [GENRE_ACTION, GENRE_DRAMA] }),
  make_subject({ media_id: ENTRY_ETA_ID, genres: [GENRE_COMEDY] }),
  make_subject({ media_id: ENTRY_THETA_ID, genres: [GENRE_ACTION] }),
];

const EVERY_FILTER_OFF = create_default_media_filters();
const ACTION_ONLY_FILTERS = filters_with({ genres: set_choice(SET_ACTION_INCLUDE, [GENRE_ACTION]) });
const FIRST_CATEGORY_HIDDEN_IDS: readonly number[] = [ENTRY_BETA_ID, ENTRY_ETA_ID];
const SECOND_CATEGORY_HIDDEN_IDS: readonly number[] = [ENTRY_DELTA_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID, ENTRY_DROPPED_FROM_CATALOG_ID];
const ACTION_IDS: readonly number[] = [ENTRY_ALPHA_ID, ENTRY_BETA_ID, ENTRY_DELTA_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID];
const ALL_IDS: readonly number[] = PIPELINE_SUBJECTS.map((subject) => subject.entry.media_id);

const PIPELINE_CASES: Readonly<Record<string, pipeline_case>> = {
  action_with_the_first_category_hiding_hidden_leaves_four: [[ENTRY_ALPHA_ID, ENTRY_DELTA_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID], ACTION_ONLY_FILTERS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, FIRST_CATEGORY_HIDDEN_IDS],
  action_with_the_first_category_showing_only_hidden_leaves_beta: [[ENTRY_BETA_ID], ACTION_ONLY_FILTERS, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, FIRST_CATEGORY_HIDDEN_IDS],
  action_with_the_first_category_showing_all_leaves_five: [ACTION_IDS, ACTION_ONLY_FILTERS, HIDDEN_MEDIA_MODE_SHOW_ALL, FIRST_CATEGORY_HIDDEN_IDS],
  action_with_the_second_category_hiding_hidden_leaves_two: [[ENTRY_ALPHA_ID, ENTRY_BETA_ID], ACTION_ONLY_FILTERS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, SECOND_CATEGORY_HIDDEN_IDS],
  action_with_the_second_category_showing_only_hidden_leaves_three: [[ENTRY_DELTA_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID], ACTION_ONLY_FILTERS, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, SECOND_CATEGORY_HIDDEN_IDS],
  every_filter_off_with_the_first_category_hiding_hidden_leaves_six: [
    [ENTRY_ALPHA_ID, ENTRY_GAMMA_ID, ENTRY_DELTA_ID, ENTRY_EPSILON_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID],
    EVERY_FILTER_OFF,
    HIDDEN_MEDIA_MODE_HIDE_HIDDEN,
    FIRST_CATEGORY_HIDDEN_IDS,
  ],
  every_filter_off_with_the_second_category_showing_only_hidden_leaves_three: [[ENTRY_DELTA_ID, ENTRY_ZETA_ID, ENTRY_THETA_ID], EVERY_FILTER_OFF, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, SECOND_CATEGORY_HIDDEN_IDS],
  every_filter_off_with_show_all_leaves_all_eight: [ALL_IDS, EVERY_FILTER_OFF, HIDDEN_MEDIA_MODE_SHOW_ALL, FIRST_CATEGORY_HIDDEN_IDS],
};

describe('media list pipeline: filters and the hidden view of one category', () => {
  test.each(Object.entries(PIPELINE_CASES))('%s', (pipeline_case_name, [expected_shown_ids, active_filters, hidden_mode_choice, hidden_id_list]) => {
    const category_hidden_view = create_hidden_media_view(hidden_mode_choice, hidden_id_list);
    const shown_subjects = select_media_list_subjects(active_filters, category_hidden_view, PIPELINE_SUBJECTS, REFERENCE_CONTEXT);
    expect(list_media_ids_of(shown_subjects), pipeline_case_name).toEqual(expected_shown_ids);
  });
});
