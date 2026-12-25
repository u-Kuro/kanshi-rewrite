import { describe, expect, test } from 'vitest';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import type { media_filter_subject, media_model_scores } from './media_filter_subject';
import { make_subject, year_only } from './media_filter_subject_test_support';
import { values_of } from './media_sort_test_support';
import { read_media_sort_values } from './media_sort_values_reader';

const LISTED_MEDIA_ID = 7;
const LISTED_WEIGHTED_SCORE = 81;
const LISTED_POPULARITY = 1200;
const LISTED_TRENDING = 14;
const LISTED_FAVOURITES = 90;
const UPDATED_AT_SECONDS = 1_700_000_000;
const UPDATED_AT_MILLISECONDS = 1_700_000_000_000;
const GIVEN_USER_SCORE = 8;
const PREDICTED_SCORE = 7.5;
const ADJUSTED_SCORE = 6.5;
const START_YEAR = 2024;

const LISTED_MEDIA = {
  media_id: LISTED_MEDIA_ID,
  weighted_score: LISTED_WEIGHTED_SCORE,
  popularity: LISTED_POPULARITY,
  trending: LISTED_TRENDING,
  favourites: LISTED_FAVOURITES,
  updated_at: UPDATED_AT_SECONDS,
  start_date: year_only({ year: START_YEAR }),
};

function listed_subject_scored(score: number, scores: media_model_scores | null = null): media_filter_subject {
  const user_entry: user_list_entry_record = { media_id: LISTED_MEDIA_ID, list_status: USER_LIST_STATUSES.current, score, progress: 0, progress_volumes: 0 };
  return make_subject(LISTED_MEDIA, null, user_entry, scores);
}

describe('the numbers a media is sorted by', () => {
  test('come from the media, the list entry and the model result', () => {
    expect(read_media_sort_values(listed_subject_scored(GIVEN_USER_SCORE, { predicted_score: PREDICTED_SCORE, adjusted_score: ADJUSTED_SCORE }))).toEqual({
      media_id: LISTED_MEDIA_ID,
      adjusted_score: ADJUSTED_SCORE,
      score: PREDICTED_SCORE,
      weighted_score: LISTED_WEIGHTED_SCORE,
      user_score: GIVEN_USER_SCORE,
      popularity: LISTED_POPULARITY,
      trending: LISTED_TRENDING,
      favourites: LISTED_FAVOURITES,
      start_time: Date.UTC(START_YEAR, 0),
      updated_time: UPDATED_AT_MILLISECONDS,
      added_time: null,
    });
  });

  test('are unknown without a list entry, a model result or any date', () => {
    expect(read_media_sort_values(make_subject({ media_id: LISTED_MEDIA_ID }))).toEqual(values_of(LISTED_MEDIA_ID, { popularity: 0, trending: 0, favourites: 0 }));
  });

  test('leave the user score unknown for a list entry that is not scored', () => {
    expect(read_media_sort_values(listed_subject_scored(0)).user_score).toBeNull();
  });
});
