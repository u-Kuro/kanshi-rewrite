import { describe, expect, test } from 'vitest';
import { HIDDEN_MEDIA_MODE_HIDE_HIDDEN, HIDDEN_MEDIA_MODE_SHOW_ALL, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN } from './media_filter_constants';
import { create_hidden_media_view, DEFAULT_HIDDEN_MEDIA_MODE, does_subject_pass_hidden_media_view, type hidden_media_mode } from './media_filter_hidden';
import type { media_filter_subject } from './media_filter_subject';
import { list_media_ids_of, make_subject } from './media_filter_subject_test_support';

type hidden_view_case = readonly [expected_shown_ids: readonly number[], chosen_mode: hidden_media_mode, category_hidden_ids: readonly number[]];

// Six entries, two categories with different hidden lists: the first hides beta and delta, the second hides delta, epsilon and zeta.
const MEDIA_ALPHA_ID = 1;
const MEDIA_BETA_ID = 2;
const MEDIA_GAMMA_ID = 3;
const MEDIA_DELTA_ID = 4;
const MEDIA_EPSILON_ID = 5;
const MEDIA_ZETA_ID = 6;
const MEDIA_DROPPED_FROM_CATALOG_ID = 99;
const ALL_MEDIA_IDS: readonly number[] = [MEDIA_ALPHA_ID, MEDIA_BETA_ID, MEDIA_GAMMA_ID, MEDIA_DELTA_ID, MEDIA_EPSILON_ID, MEDIA_ZETA_ID];
const NO_MEDIA_IDS: readonly number[] = [];
const FIRST_CATEGORY_HIDDEN_IDS: readonly number[] = [MEDIA_BETA_ID, MEDIA_DELTA_ID];
const FIRST_CATEGORY_SHOWN_IDS: readonly number[] = [MEDIA_ALPHA_ID, MEDIA_GAMMA_ID, MEDIA_EPSILON_ID, MEDIA_ZETA_ID];
const SECOND_CATEGORY_HIDDEN_IDS: readonly number[] = [MEDIA_DELTA_ID, MEDIA_EPSILON_ID, MEDIA_ZETA_ID];
const SECOND_CATEGORY_SHOWN_IDS: readonly number[] = [MEDIA_ALPHA_ID, MEDIA_BETA_ID, MEDIA_GAMMA_ID];
const HIDDEN_IDS_WITH_A_DROPPED_ONE: readonly number[] = [MEDIA_BETA_ID, MEDIA_DROPPED_FROM_CATALOG_ID];
const ALL_BUT_BETA_IDS: readonly number[] = [MEDIA_ALPHA_ID, MEDIA_GAMMA_ID, MEDIA_DELTA_ID, MEDIA_EPSILON_ID, MEDIA_ZETA_ID];

const HIDDEN_VIEW_SUBJECTS: readonly media_filter_subject[] = ALL_MEDIA_IDS.map((listed_media_id) => make_subject({ media_id: listed_media_id }));

const HIDDEN_VIEW_CASES: Readonly<Record<string, hidden_view_case>> = {
  first_category_hide_hidden_leaves_four_entries: [FIRST_CATEGORY_SHOWN_IDS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, FIRST_CATEGORY_HIDDEN_IDS],
  first_category_show_only_hidden_leaves_the_two_hidden_entries: [FIRST_CATEGORY_HIDDEN_IDS, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, FIRST_CATEGORY_HIDDEN_IDS],
  first_category_show_all_leaves_six_entries: [ALL_MEDIA_IDS, HIDDEN_MEDIA_MODE_SHOW_ALL, FIRST_CATEGORY_HIDDEN_IDS],
  second_category_hide_hidden_leaves_three_entries: [SECOND_CATEGORY_SHOWN_IDS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, SECOND_CATEGORY_HIDDEN_IDS],
  second_category_show_only_hidden_leaves_the_three_hidden_entries: [SECOND_CATEGORY_HIDDEN_IDS, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, SECOND_CATEGORY_HIDDEN_IDS],
  second_category_show_all_leaves_six_entries: [ALL_MEDIA_IDS, HIDDEN_MEDIA_MODE_SHOW_ALL, SECOND_CATEGORY_HIDDEN_IDS],
  an_empty_hidden_list_with_hide_hidden_leaves_every_entry: [ALL_MEDIA_IDS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, NO_MEDIA_IDS],
  an_empty_hidden_list_with_show_only_hidden_leaves_none: [NO_MEDIA_IDS, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, NO_MEDIA_IDS],
  a_hidden_id_the_catalog_dropped_changes_nothing: [ALL_BUT_BETA_IDS, HIDDEN_MEDIA_MODE_HIDE_HIDDEN, HIDDEN_IDS_WITH_A_DROPPED_ONE],
};

describe('hidden media view per category', () => {
  test.each(Object.entries(HIDDEN_VIEW_CASES))('%s', (view_case_name, [expected_shown_ids, chosen_mode, category_hidden_ids]) => {
    const hidden_view = create_hidden_media_view(chosen_mode, category_hidden_ids);
    const shown_subjects = HIDDEN_VIEW_SUBJECTS.filter((subject) => does_subject_pass_hidden_media_view(hidden_view, subject));
    expect(list_media_ids_of(shown_subjects), view_case_name).toEqual(expected_shown_ids);
  });

  test('a new category hides its hidden entries by default', () => {
    expect(DEFAULT_HIDDEN_MEDIA_MODE).toBe(HIDDEN_MEDIA_MODE_HIDE_HIDDEN);
  });
});
