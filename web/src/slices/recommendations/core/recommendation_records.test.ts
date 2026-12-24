import { RECOMMENDATION_LEVELS } from './recommendation_levels';
import { assign_recommendation_levels, type recommendation_candidate } from './recommendation_records';
import { describe, expect, test } from 'vitest';

const HIGH_USER_SCORE = 8;
const MIDDLE_USER_SCORE = 7;
const LOW_USER_SCORE = 3;
const SCORE_BELOW_MEAN = 4;
const SCORE_AT_MEAN = 5;
const SCORE_ABOVE_MEAN = 6;

// The mean user score is (8 + 7 + 3) / 3 = 6, so media 1 and 2 are liked: the mean of their predicted scores 10 and 6 is 8.
// The mean of all six predicted scores is 39 / 6 = 6.5.
const MIXED_CANDIDATES: readonly recommendation_candidate[] = [
  { media_id: 1, predicted_score: 10, adjusted_score: 1, user_score: HIGH_USER_SCORE },
  { media_id: 2, predicted_score: 6, adjusted_score: 2, user_score: MIDDLE_USER_SCORE },
  { media_id: 3, predicted_score: 9, adjusted_score: 3, user_score: null },
  { media_id: 4, predicted_score: 5, adjusted_score: 4, user_score: null },
  { media_id: 6, predicted_score: 7, adjusted_score: 6, user_score: null },
  { media_id: 5, predicted_score: 2, adjusted_score: 5, user_score: LOW_USER_SCORE },
];

type carried_candidate_fields = Pick<recommendation_candidate, 'media_id' | 'predicted_score' | 'adjusted_score'>;

function carried_fields(source: carried_candidate_fields): carried_candidate_fields {
  return { media_id: source.media_id, predicted_score: source.predicted_score, adjusted_score: source.adjusted_score };
}

type assigned_records = ReturnType<typeof assign_recommendation_levels>;

function levels_of(records: assigned_records): assigned_records[number]['recommendation_level'][] {
  return records.map((record) => record.recommendation_level);
}

describe('assign_recommendation_levels', () => {
  test('levels follow the mean of the liked media and the mean of all media, and both scores are kept', () => {
    const records = assign_recommendation_levels(MIXED_CANDIDATES, [HIGH_USER_SCORE, MIDDLE_USER_SCORE, LOW_USER_SCORE]);
    expect(levels_of(records)).toEqual([
      RECOMMENDATION_LEVELS.above_liked_media_mean,
      RECOMMENDATION_LEVELS.not_recommended,
      RECOMMENDATION_LEVELS.above_liked_media_mean,
      RECOMMENDATION_LEVELS.not_recommended,
      RECOMMENDATION_LEVELS.above_all_media_mean,
      RECOMMENDATION_LEVELS.not_recommended,
    ]);
    expect(records.map((record) => carried_fields(record))).toEqual(MIXED_CANDIDATES.map((candidate) => carried_fields(candidate)));
  });

  test('without a liked media the levels use the mean of all media alone', () => {
    // The mean user score is (3 + 7) / 2 = 5 and the one scored media has 3, so nothing is liked. The mean predicted score is 5.
    const candidates_without_liked = [
      { user_score: null, media_id: 1, adjusted_score: 11, predicted_score: 3 },
      { user_score: LOW_USER_SCORE, media_id: 2, adjusted_score: 12, predicted_score: 7 },
    ];
    const [first_record, second_record] = assign_recommendation_levels(candidates_without_liked, [LOW_USER_SCORE, MIDDLE_USER_SCORE]);
    expect(first_record?.recommendation_level).toBe(RECOMMENDATION_LEVELS.not_recommended);
    expect(second_record?.recommendation_level).toBe(RECOMMENDATION_LEVELS.above_all_media_mean);
  });

  test('a score equal to the mean of all media is not above it', () => {
    const mean_boundary_candidates = [SCORE_BELOW_MEAN, SCORE_AT_MEAN, SCORE_ABOVE_MEAN].map((predicted_score, index) => ({
      media_id: index + 1,
      predicted_score,
      adjusted_score: predicted_score,
      user_score: null,
    }));
    expect(levels_of(assign_recommendation_levels(mean_boundary_candidates, []))).toEqual([
      RECOMMENDATION_LEVELS.not_recommended,
      RECOMMENDATION_LEVELS.not_recommended,
      RECOMMENDATION_LEVELS.above_all_media_mean,
    ]);
  });

  test('no candidates give no records', () => {
    expect(assign_recommendation_levels([], [HIGH_USER_SCORE])).toEqual([]);
  });
});
