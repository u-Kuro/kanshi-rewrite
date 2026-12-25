import { SORT_DIRECTION_ASCENDING, SORT_DIRECTION_DESCENDING, SORT_KEY_ADJUSTED_SCORE, SORT_KEY_DATE, SORT_KEY_DATE_ADDED, SORT_KEY_DATE_UPDATED, SORT_KEY_FAVOURITES, SORT_KEY_POPULARITY, SORT_KEY_SCORE, SORT_KEY_TRENDING, SORT_KEY_USER_SCORE, SORT_KEY_WEIGHTED_SCORE } from '../../../kernel';
import { describe, expect, test } from 'vitest';
import { USER_LIST_STATUSES } from '../../user_list';
import type { media_filter_subject } from './media_filter_subject';
import { make_subject, year_only } from './media_filter_subject_test_support';
import type { media_sort_choice } from './media_sort_compare';
import { sort_media_subjects } from './media_sort_pipeline';
import type { media_model_scores } from './media_filter_subject';

type ordering_case = readonly [sort_key: media_sort_choice['sort_key'], descending_ids: number[], ascending_ids: number[]];

const ID_ONE = 1;
const ID_TWO = 2;
const ID_THREE = 3;
/** A media with no score, user entry or date, and with every count at zero. */
const ID_BARE = 4;
const LOW = 10;
const MIDDLE = 20;
const HIGH = 30;
const START_YEAR_BASE = 2000;

interface ranked_numbers {
  readonly weighted: number;
  readonly user: number;
  readonly popularity: number;
  readonly trending: number;
  readonly favourites: number;
  readonly started: number;
  readonly updated: number;
}

const SCORES: ReadonlyMap<number, media_model_scores> = new Map([
  [ID_ONE, { adjusted_score: HIGH, predicted_score: LOW }],
  [ID_TWO, { adjusted_score: MIDDLE, predicted_score: HIGH }],
  [ID_THREE, { adjusted_score: LOW, predicted_score: MIDDLE }],
]);

function ranked_subject(media_id: number, ranks: ranked_numbers): media_filter_subject {
  return make_subject(
    {
      media_id,
      weighted_score: ranks.weighted,
      popularity: ranks.popularity,
      trending: ranks.trending,
      favourites: ranks.favourites,
      start_date: year_only({ year: START_YEAR_BASE + ranks.started }),
      updated_at: ranks.updated,
    },
    null,
    { media_id, list_status: USER_LIST_STATUSES.completed, score: ranks.user, progress: 0, progress_volumes: 0 },
    SCORES.get(media_id),
  );
}

const SUBJECTS: readonly media_filter_subject[] = [
  ranked_subject(ID_ONE, { weighted: MIDDLE, user: HIGH, popularity: MIDDLE, trending: LOW, favourites: LOW, started: MIDDLE, updated: LOW }),
  make_subject({ media_id: ID_BARE }),
  ranked_subject(ID_TWO, { weighted: LOW, user: LOW, popularity: HIGH, trending: MIDDLE, favourites: HIGH, started: HIGH, updated: MIDDLE }),
  ranked_subject(ID_THREE, { weighted: HIGH, user: MIDDLE, popularity: LOW, trending: HIGH, favourites: MIDDLE, started: LOW, updated: HIGH }),
];

function sorted_media_ids(sort_key: media_sort_choice['sort_key'], sort_direction: media_sort_choice['sort_direction']): readonly number[] {
  return sort_media_subjects(SUBJECTS, { sort_key, sort_direction }).map((sorted_subject) => sorted_subject.entry.media_id);
}

describe('sorting the subjects of a list', () => {
  test.each<ordering_case>([
    [SORT_KEY_ADJUSTED_SCORE, [ID_ONE, ID_TWO, ID_THREE, ID_BARE], [ID_THREE, ID_TWO, ID_ONE, ID_BARE]],
    [SORT_KEY_SCORE, [ID_TWO, ID_THREE, ID_ONE, ID_BARE], [ID_ONE, ID_THREE, ID_TWO, ID_BARE]],
    [SORT_KEY_WEIGHTED_SCORE, [ID_THREE, ID_ONE, ID_TWO, ID_BARE], [ID_TWO, ID_ONE, ID_THREE, ID_BARE]],
    [SORT_KEY_USER_SCORE, [ID_ONE, ID_THREE, ID_TWO, ID_BARE], [ID_TWO, ID_THREE, ID_ONE, ID_BARE]],
    [SORT_KEY_POPULARITY, [ID_TWO, ID_ONE, ID_THREE, ID_BARE], [ID_BARE, ID_THREE, ID_ONE, ID_TWO]],
    [SORT_KEY_TRENDING, [ID_THREE, ID_TWO, ID_ONE, ID_BARE], [ID_BARE, ID_ONE, ID_TWO, ID_THREE]],
    [SORT_KEY_FAVOURITES, [ID_TWO, ID_THREE, ID_ONE, ID_BARE], [ID_BARE, ID_ONE, ID_THREE, ID_TWO]],
    [SORT_KEY_DATE, [ID_TWO, ID_ONE, ID_THREE, ID_BARE], [ID_THREE, ID_ONE, ID_TWO, ID_BARE]],
    [SORT_KEY_DATE_UPDATED, [ID_THREE, ID_TWO, ID_ONE, ID_BARE], [ID_ONE, ID_TWO, ID_THREE, ID_BARE]],
    [SORT_KEY_DATE_ADDED, [ID_BARE, ID_THREE, ID_TWO, ID_ONE], [ID_ONE, ID_TWO, ID_THREE, ID_BARE]],
  ])('orders by %s in both directions', (sort_key, descending_ids, ascending_ids) => {
    expect(sorted_media_ids(sort_key, SORT_DIRECTION_DESCENDING)).toEqual(descending_ids);
    expect(sorted_media_ids(sort_key, SORT_DIRECTION_ASCENDING)).toEqual(ascending_ids);
  });

  test('gives a new list and leaves the given one in its order', () => {
    const given_subjects = [...SUBJECTS];
    const sorted_subjects = sort_media_subjects(given_subjects, { sort_key: SORT_KEY_SCORE, sort_direction: SORT_DIRECTION_DESCENDING });
    expect(sorted_subjects).not.toBe(given_subjects);
    expect(given_subjects).toEqual(SUBJECTS);
  });
});
