import { mean_or_zero } from './mean_or_zero';
import { RECOMMENDATION_LEVELS } from './recommendation_levels';
import type { recommendation_entry_record } from './recommendation_record';

type recommendation_level = recommendation_entry_record['recommendation_level'];

/** One media the model has scored, with both scores already moved into the user's score range. */
export type recommendation_candidate = {
  readonly media_id: number;
  readonly predicted_score: number;
  readonly adjusted_score: number;
  /** The score the user gave this media, or null when they gave none (the old userScore, which was only set above zero). */
  readonly user_score: number | null;
};

/** The mean predicted score of the media the user scored above their own mean score, or null when there is none (the old meanScoreAbove, undefined then). */
function mean_predicted_score_of_liked_media(candidates: readonly recommendation_candidate[], mean_user_score: number): number | null {
  const liked_predicted_scores = candidates
    .filter((candidate) => candidate.user_score !== null && candidate.user_score > mean_user_score)
    .map((candidate) => candidate.predicted_score);
  return liked_predicted_scores.length > 0 ? mean_or_zero(liked_predicted_scores) : null;
}

function recommendation_level_of(predicted_score: number, liked_media_mean_predicted_score: number | null, all_media_mean_predicted_score: number): recommendation_level {
  if (liked_media_mean_predicted_score !== null && predicted_score > liked_media_mean_predicted_score) {
    return RECOMMENDATION_LEVELS.above_liked_media_mean;
  }
  return predicted_score > all_media_mean_predicted_score ? RECOMMENDATION_LEVELS.above_all_media_mean : RECOMMENDATION_LEVELS.not_recommended;
}

/** The slim record of each candidate with its level (the old indexRecommendedEntries and the slim buildRecommendedEntry): above the mean predicted score of the liked media, above the mean of all candidates, or neither; a score equal to a mean is not above it. user_scores are the scores of the user's whole list, their mean decides which media are liked. The order of the candidates is kept. */
export function assign_recommendation_levels(candidates: readonly recommendation_candidate[], user_scores: readonly number[]): recommendation_entry_record[] {
  const all_media_mean_predicted_score = mean_or_zero(candidates.map((candidate) => candidate.predicted_score));
  const liked_media_mean_predicted_score = mean_predicted_score_of_liked_media(candidates, mean_or_zero(user_scores));
  return candidates.map((candidate) => ({
    media_id: candidate.media_id,
    predicted_score: candidate.predicted_score,
    adjusted_score: candidate.adjusted_score,
    recommendation_level: recommendation_level_of(candidate.predicted_score, liked_media_mean_predicted_score, all_media_mean_predicted_score),
  }));
}
