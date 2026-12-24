import { SORT_DIRECTIONS, SORT_DIRECTION_ASCENDING, SORT_DIRECTION_DESCENDING, SORT_KEYS, SORT_KEY_ADJUSTED_SCORE, SORT_KEY_DATE, SORT_KEY_DATE_ADDED, SORT_KEY_DATE_UPDATED, SORT_KEY_FAVOURITES, SORT_KEY_POPULARITY, SORT_KEY_SCORE, SORT_KEY_TRENDING, SORT_KEY_USER_SCORE, SORT_KEY_WEIGHTED_SCORE } from '../../../kernel';
import { describe, expect, test } from 'vitest';
import { SORT_CHAINS, type media_sort_key } from './media_sort_chains';
import { compare_media_sort_values, type media_sort_direction } from './media_sort_compare';
import { SORT_VALUE_ADJUSTED_SCORE, SORT_VALUE_FAVOURITES, SORT_VALUE_MEDIA_ID, SORT_VALUE_POPULARITY, SORT_VALUE_SCORE, SORT_VALUE_START_TIME, SORT_VALUE_TRENDING, SORT_VALUE_UPDATED_TIME, SORT_VALUE_USER_SCORE, SORT_VALUE_WEIGHTED_SCORE } from './media_sort_constants';
import { values_of } from './media_sort_test_support';
import type { media_sort_value_name, media_sort_values } from './media_sort_values';

type fixture_case = readonly [expected_media_ids: readonly number[], sort_key: media_sort_key, sort_direction: media_sort_direction];

const ENTRY_FIRST_ID = 1;
const ENTRY_SECOND_ID = 2;
const ENTRY_THIRD_ID = 3;
const ENTRY_FOURTH_ID = 4;
const ENTRY_FIFTH_ID = 5;
const ENTRY_SIXTH_ID = 6;
const ENTRY_SEVENTH_ID = 7;

const EQUAL_NUMBER = 5;
const LOWER_NUMBER = 1;
const HIGHER_NUMBER = 2;
const LOWER_AFTER_DECIDING = 0;
const HIGHER_AFTER_DECIDING = 9;

function ordered_media_ids(sort_key: media_sort_key, sort_direction: media_sort_direction, listed_values: readonly media_sort_values[]): readonly number[] {
  return [...listed_values].sort((first_values, second_values) => compare_media_sort_values({ sort_key, sort_direction }, first_values, second_values)).map((sorted_values) => sorted_values.media_id);
}

// Six media listed out of order. Ids 2 and 5 tie on every number except the popularity; ids 4 and 6 lack the popularity and the start time.
const TIED_NUMBERS: Partial<media_sort_values> = { adjusted_score: 80, user_score: 9, score: 40, trending: 5, start_time: 3000 };
const FIXTURE_VALUES: readonly media_sort_values[] = [
  values_of(ENTRY_FOURTH_ID, { user_score: 8, score: 60, trending: 20, favourites: 3 }),
  values_of(ENTRY_FIRST_ID, { adjusted_score: 80, user_score: 7, score: 50, trending: 10, popularity: 100, start_time: 1000 }),
  values_of(ENTRY_SIXTH_ID, { adjusted_score: 60, user_score: 5 }),
  values_of(ENTRY_THIRD_ID, { adjusted_score: 90, score: 10, trending: 1, popularity: 100, start_time: 2000 }),
  values_of(ENTRY_FIFTH_ID, { ...TIED_NUMBERS, popularity: 150 }),
  values_of(ENTRY_SECOND_ID, { ...TIED_NUMBERS, popularity: 200 }),
];

// Ascending by popularity and ascending by date list the six media in the same order.
const ASCENDING_POPULARITY_AND_DATE_ORDER: readonly number[] = [ENTRY_FIRST_ID, ENTRY_THIRD_ID, ENTRY_FIFTH_ID, ENTRY_SECOND_ID, ENTRY_SIXTH_ID, ENTRY_FOURTH_ID];

const FIXTURE_CASES: Readonly<Record<string, fixture_case>> = {
  adjusted_score_descending_falls_through_to_the_user_score_then_keeps_the_input_order: [[ENTRY_THIRD_ID, ENTRY_FIFTH_ID, ENTRY_SECOND_ID, ENTRY_FIRST_ID, ENTRY_SIXTH_ID, ENTRY_FOURTH_ID], SORT_KEY_ADJUSTED_SCORE, SORT_DIRECTION_DESCENDING],
  adjusted_score_ascending_is_the_reverse_with_the_missing_one_last_and_ties_in_input_order: [[ENTRY_SIXTH_ID, ENTRY_FIRST_ID, ENTRY_FIFTH_ID, ENTRY_SECOND_ID, ENTRY_THIRD_ID, ENTRY_FOURTH_ID], SORT_KEY_ADJUSTED_SCORE, SORT_DIRECTION_ASCENDING],
  popularity_descending_breaks_the_tie_at_one_hundred_by_the_user_score: [[ENTRY_SECOND_ID, ENTRY_FIFTH_ID, ENTRY_FIRST_ID, ENTRY_THIRD_ID, ENTRY_FOURTH_ID, ENTRY_SIXTH_ID], SORT_KEY_POPULARITY, SORT_DIRECTION_DESCENDING],
  popularity_ascending_puts_the_two_missing_ones_last_by_user_score: [ASCENDING_POPULARITY_AND_DATE_ORDER, SORT_KEY_POPULARITY, SORT_DIRECTION_ASCENDING],
  date_descending_breaks_the_tie_at_3000_by_the_popularity: [[ENTRY_SECOND_ID, ENTRY_FIFTH_ID, ENTRY_THIRD_ID, ENTRY_FIRST_ID, ENTRY_FOURTH_ID, ENTRY_SIXTH_ID], SORT_KEY_DATE, SORT_DIRECTION_DESCENDING],
  date_ascending_puts_the_undated_last: [ASCENDING_POPULARITY_AND_DATE_ORDER, SORT_KEY_DATE, SORT_DIRECTION_ASCENDING],
  date_added_descending_follows_the_media_id: [[ENTRY_SIXTH_ID, ENTRY_FIFTH_ID, ENTRY_FOURTH_ID, ENTRY_THIRD_ID, ENTRY_SECOND_ID, ENTRY_FIRST_ID], SORT_KEY_DATE_ADDED, SORT_DIRECTION_DESCENDING],
  date_added_ascending_follows_the_media_id: [[ENTRY_FIRST_ID, ENTRY_SECOND_ID, ENTRY_THIRD_ID, ENTRY_FOURTH_ID, ENTRY_FIFTH_ID, ENTRY_SIXTH_ID], SORT_KEY_DATE_ADDED, SORT_DIRECTION_ASCENDING],
};

// Each sort key starts with its own number; date updated reads the user's update time and date added the media id.
const FIRST_VALUE_BY_KEY: Readonly<Record<media_sort_key, media_sort_value_name>> = {
  [SORT_KEY_ADJUSTED_SCORE]: SORT_VALUE_ADJUSTED_SCORE,
  [SORT_KEY_SCORE]: SORT_VALUE_SCORE,
  [SORT_KEY_WEIGHTED_SCORE]: SORT_VALUE_WEIGHTED_SCORE,
  [SORT_KEY_USER_SCORE]: SORT_VALUE_USER_SCORE,
  [SORT_KEY_POPULARITY]: SORT_VALUE_POPULARITY,
  [SORT_KEY_TRENDING]: SORT_VALUE_TRENDING,
  [SORT_KEY_FAVOURITES]: SORT_VALUE_FAVOURITES,
  [SORT_KEY_DATE_UPDATED]: SORT_VALUE_UPDATED_TIME,
  [SORT_KEY_DATE_ADDED]: SORT_VALUE_MEDIA_ID,
  [SORT_KEY_DATE]: SORT_VALUE_START_TIME,
};

function every_number_equal(): Record<media_sort_value_name, number> {
  return {
    media_id: EQUAL_NUMBER,
    adjusted_score: EQUAL_NUMBER,
    score: EQUAL_NUMBER,
    weighted_score: EQUAL_NUMBER,
    user_score: EQUAL_NUMBER,
    popularity: EQUAL_NUMBER,
    trending: EQUAL_NUMBER,
    favourites: EQUAL_NUMBER,
    start_time: EQUAL_NUMBER,
    updated_time: EQUAL_NUMBER,
    added_time: EQUAL_NUMBER,
  };
}

/** Two media that tie on the chain up to the deciding position, differ there (the second is higher), and lean the other way on every later number. */
function pair_decided_at(value_chain: readonly media_sort_value_name[], deciding_position: number): readonly [media_sort_values, media_sort_values] {
  const lower_pair_member = every_number_equal();
  const higher_pair_member = every_number_equal();
  value_chain.forEach((chained_value_name, chain_position) => {
    if (chain_position === deciding_position) {
      lower_pair_member[chained_value_name] = LOWER_NUMBER;
      higher_pair_member[chained_value_name] = HIGHER_NUMBER;
    } else if (chain_position > deciding_position) {
      lower_pair_member[chained_value_name] = HIGHER_AFTER_DECIDING;
      higher_pair_member[chained_value_name] = LOWER_AFTER_DECIDING;
    }
  });
  return [lower_pair_member, higher_pair_member];
}

const CHAIN_POSITION_CASES = SORT_KEYS.flatMap((sort_key) => Array.from(SORT_CHAINS[sort_key].keys(), (chain_position) => [sort_key, chain_position] as const));

describe('media sort comparison', () => {
  test.each(Object.entries(FIXTURE_CASES))('%s', (fixture_case_name, [expected_media_ids, sort_key, sort_direction]) => {
    expect(ordered_media_ids(sort_key, sort_direction, FIXTURE_VALUES), fixture_case_name).toEqual(expected_media_ids);
  });

  test.each(SORT_KEYS)('%s starts with its own number', (sort_key) => {
    expect(SORT_CHAINS[sort_key][0]).toBe(FIRST_VALUE_BY_KEY[sort_key]);
  });

  test.each(CHAIN_POSITION_CASES)('%s: the number at chain position %i decides and later numbers do not', (sort_key, deciding_position) => {
    const [lower_pair_member, higher_pair_member] = pair_decided_at(SORT_CHAINS[sort_key], deciding_position);
    const descending_order = compare_media_sort_values({ sort_key, sort_direction: SORT_DIRECTION_DESCENDING }, lower_pair_member, higher_pair_member);
    const ascending_order = compare_media_sort_values({ sort_key, sort_direction: SORT_DIRECTION_ASCENDING }, lower_pair_member, higher_pair_member);
    expect([Math.sign(descending_order), Math.sign(ascending_order)]).toEqual([1, -1]);
  });

  test.each(SORT_DIRECTIONS)('a full tie keeps the input order in %s order', (sort_direction) => {
    const tied_values = [values_of(ENTRY_SEVENTH_ID, {}), values_of(ENTRY_FIFTH_ID, {}), values_of(ENTRY_SIXTH_ID, {})];
    expect(ordered_media_ids(SORT_KEY_ADJUSTED_SCORE, sort_direction, tied_values)).toEqual([ENTRY_SEVENTH_ID, ENTRY_FIFTH_ID, ENTRY_SIXTH_ID]);
  });

  test('a missing or non-finite number goes last in both directions and ties among the missing keep the input order', () => {
    const popularity_values = [values_of(ENTRY_FIRST_ID, { popularity: 3 }), values_of(ENTRY_FOURTH_ID, { popularity: Number.NaN }), values_of(ENTRY_THIRD_ID, { popularity: 1 }), values_of(ENTRY_SECOND_ID, {})];
    expect(ordered_media_ids(SORT_KEY_POPULARITY, SORT_DIRECTION_ASCENDING, popularity_values)).toEqual([ENTRY_THIRD_ID, ENTRY_FIRST_ID, ENTRY_FOURTH_ID, ENTRY_SECOND_ID]);
    expect(ordered_media_ids(SORT_KEY_POPULARITY, SORT_DIRECTION_DESCENDING, popularity_values)).toEqual([ENTRY_FIRST_ID, ENTRY_THIRD_ID, ENTRY_FOURTH_ID, ENTRY_SECOND_ID]);
  });
});
