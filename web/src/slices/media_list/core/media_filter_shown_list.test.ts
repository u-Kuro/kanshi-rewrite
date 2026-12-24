import { describe, expect, test } from 'vitest';
import { NUMBER_RANGE_MODE_INSIDE, SET_ACTION_EXCLUDE, SET_ACTION_INCLUDE, SET_MODE_ALL, type set_condition } from '../../../kernel';
import { CUSTOM_DISLIKE_FIELDS, CUSTOM_DISLIKE_STRENGTH, type custom_dislike_record, type custom_dislike_strength } from '../../custom_dislikes';
import { FIRST_CALENDAR_MONTH, SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED } from './media_filter_constants';
import { create_off_set_condition } from './media_filter_defaults';
import { create_media_filter_context } from './media_filter_context';
import { filter_media_subjects } from './media_filter_engine';
import type { media_filter_subject } from './media_filter_subject';
import { filters_with, list_media_ids_of, make_subject, range_choice, REFERENCE_CLOCK_YEAR, set_choice, type range_bounds } from './media_filter_subject_test_support';

const SUBJECT_ID = { strong_first: 1, strong_second: 2, mild_only: 3, clean_first: 4, clean_second: 5 } as const;
const GENRE = { action: 'Action', comedy: 'Comedy', drama: 'Drama' } as const;
const EPISODE_COUNT = { short: 6, standard: 12, long: 24 } as const;
const SHORT_SERIES_BOUNDS: range_bounds = { lower_edge: 1, upper_edge: 8 };
const CLOCK_READING = { year: REFERENCE_CLOCK_YEAR, month: FIRST_CALENDAR_MONTH };

const STRONGLY_DISLIKED_IDS = [SUBJECT_ID.strong_first, SUBJECT_ID.strong_second] as const;
const MILDLY_DISLIKED_IDS = [SUBJECT_ID.mild_only] as const;
const UNTOUCHED_IDS = [SUBJECT_ID.clean_first, SUBJECT_ID.clean_second] as const;
const ALL_SUBJECT_IDS: readonly number[] = Object.values(SUBJECT_ID);

function make_listed_subject(media_id: number, genre_name: string, episode_count: number): media_filter_subject {
  return make_subject({ media_id, genres: [genre_name], episodes: episode_count });
}

/** Two action titles (strong dislike), one short comedy (mild dislike), two untouched dramas. */
const SUBJECTS: readonly media_filter_subject[] = [
  make_listed_subject(SUBJECT_ID.strong_first, GENRE.action, EPISODE_COUNT.standard),
  make_listed_subject(SUBJECT_ID.strong_second, GENRE.action, EPISODE_COUNT.long),
  make_listed_subject(SUBJECT_ID.mild_only, GENRE.comedy, EPISODE_COUNT.short),
  make_listed_subject(SUBJECT_ID.clean_first, GENRE.drama, EPISODE_COUNT.standard),
  make_listed_subject(SUBJECT_ID.clean_second, GENRE.drama, EPISODE_COUNT.long),
];

function make_dislike(field_name: custom_dislike_record['field_name'], strength: custom_dislike_strength, condition: custom_dislike_record['condition']): custom_dislike_record {
  return { field_name, strength, condition };
}

const STRONG_ACTION_DISLIKE = make_dislike(CUSTOM_DISLIKE_FIELDS.genres, CUSTOM_DISLIKE_STRENGTH.strong, set_choice(SET_ACTION_INCLUDE, [GENRE.action]));
const MILD_SHORT_SERIES_DISLIKE = make_dislike(CUSTOM_DISLIKE_FIELDS.episodes, CUSTOM_DISLIKE_STRENGTH.mild, range_choice(NUMBER_RANGE_MODE_INSIDE, SHORT_SERIES_BOUNDS));
const OFF_FORMAT_DISLIKE = make_dislike(CUSTOM_DISLIKE_FIELDS.format, CUSTOM_DISLIKE_STRENGTH.strong, create_off_set_condition());
const BOTH_DISLIKES = [STRONG_ACTION_DISLIKE, MILD_SHORT_SERIES_DISLIKE];
const ONLY_STRONG_DISLIKES = [STRONG_ACTION_DISLIKE];

const NON_DISLIKED_CHOICE = set_choice(SET_ACTION_INCLUDE, [SHOWN_LIST_NON_CUSTOM_DISLIKED]);
const NON_SEMI_DISLIKED_CHOICE = set_choice(SET_ACTION_INCLUDE, [SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED]);
const BOTH_VALUES_CHOICE = set_choice(SET_ACTION_INCLUDE, [SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED], SET_MODE_ALL);
const NOT_NON_DISLIKED_CHOICE = set_choice(SET_ACTION_EXCLUDE, [SHOWN_LIST_NON_CUSTOM_DISLIKED]);
const NOT_NON_SEMI_DISLIKED_CHOICE = set_choice(SET_ACTION_EXCLUDE, [SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED]);
const NOT_EITHER_VALUE_CHOICE = set_choice(SET_ACTION_EXCLUDE, [SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED, SHOWN_LIST_NON_CUSTOM_DISLIKED]);

type shown_list_case = readonly [expected_passing_ids: readonly number[], shown_list_condition: set_condition, active_dislikes: readonly custom_dislike_record[]];

const SHOWN_LIST_CASES: Readonly<Record<string, shown_list_case>> = {
  'without dislikes every subject carries both values': [ALL_SUBJECT_IDS, NON_DISLIKED_CHOICE, []],
  'a strong dislike removes its subjects from Non-Custom-Disliked': [[...MILDLY_DISLIKED_IDS, ...UNTOUCHED_IDS], NON_DISLIKED_CHOICE, BOTH_DISLIKES],
  'a mild dislike removes its subjects from Non-Custom-Semi-Disliked': [[...STRONGLY_DISLIKED_IDS, ...UNTOUCHED_IDS], NON_SEMI_DISLIKED_CHOICE, BOTH_DISLIKES],
  'both values in all mode keep only the subjects no dislike marks': [UNTOUCHED_IDS, BOTH_VALUES_CHOICE, BOTH_DISLIKES],
  'excluding Non-Custom-Disliked keeps the strongly disliked subjects': [STRONGLY_DISLIKED_IDS, NOT_NON_DISLIKED_CHOICE, BOTH_DISLIKES],
  'a dislike whose condition is off marks no subject': [ALL_SUBJECT_IDS, NON_DISLIKED_CHOICE, [OFF_FORMAT_DISLIKE]],
  'a Shown List condition that is off ignores the dislikes': [ALL_SUBJECT_IDS, create_off_set_condition(), BOTH_DISLIKES],
  'an exclude choice is skipped while no dislike exists at all (D146)': [ALL_SUBJECT_IDS, NOT_NON_DISLIKED_CHOICE, []],
  'excluding Non-Custom-Semi-Disliked is skipped while only a strong dislike exists': [ALL_SUBJECT_IDS, NOT_NON_SEMI_DISLIKED_CHOICE, ONLY_STRONG_DISLIKES],
  'excluding both values keeps the strongly disliked subjects while only a strong dislike exists': [STRONGLY_DISLIKED_IDS, NOT_EITHER_VALUE_CHOICE, ONLY_STRONG_DISLIKES],
};

describe('the Shown List filter fed by custom dislikes (D139)', () => {
  test.each(Object.entries(SHOWN_LIST_CASES))('%s', (case_name, [expected_passing_ids, shown_list_condition, active_dislikes]) => {
    const context = create_media_filter_context(CLOCK_READING, active_dislikes);
    const passing_subjects = filter_media_subjects(filters_with({ shown_list: shown_list_condition }), SUBJECTS, context);
    expect(list_media_ids_of(passing_subjects), case_name).toEqual(expected_passing_ids);
  });
});
