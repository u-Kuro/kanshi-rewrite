import { number_at } from './number_access';
import { UNSCORED_SCORE } from './training_rows_constants';
import {
  DEFAULT_SCORE_RANGE_MAXIMUM,
  LOWEST_SCORE_RANGE_MINIMUM,
  SCORE_SCALE_LARGEST_MAXIMUM,
  SCORE_SCALE_MAXIMUMS,
} from './user_score_range_constants';

/** The lowest and highest score a user can give, as far as their own scores show. */
export type user_score_range = {
  readonly min: number;
  readonly max: number;
};

function scale_maximum_for(highest_score: number): number {
  return SCORE_SCALE_MAXIMUMS.find((scale_maximum) => highest_score <= scale_maximum) ?? SCORE_SCALE_LARGEST_MAXIMUM;
}

/** The score range of a user from the scores they gave (the old inferAutomaticUserScoreRange): scores that are not finite or not above zero are ignored; the minimum is the lowest score or 0.1 when that is lower; the maximum is the smallest scale (3, 5, 10, 100) that holds the highest score. */
export function infer_automatic_user_score_range(scores: ArrayLike<number>): user_score_range {
  let lowest_score = LOWEST_SCORE_RANGE_MINIMUM;
  let highest_score = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < scores.length; index += 1) {
    const score = number_at(scores, index);
    if (Number.isFinite(score) && score > UNSCORED_SCORE) {
      lowest_score = Math.min(lowest_score, score);
      highest_score = Math.max(highest_score, score);
    }
  }
  if (highest_score === Number.NEGATIVE_INFINITY) {
    return { min: LOWEST_SCORE_RANGE_MINIMUM, max: DEFAULT_SCORE_RANGE_MAXIMUM };
  }
  return { min: lowest_score, max: scale_maximum_for(highest_score) };
}
