import { PERCENT_FULL } from './user_score_range_constants';
import { UNSCORED_SCORE } from './training_rows_constants';
import { number_at } from './number_access';
import type { user_score_range } from './user_score_range';

/** The mean absolute error between the scores a user gave and the predicted scores, as a percent of the score range (the old calculateNmaePercent). Pairs where the actual score is not above zero or the prediction is not finite are skipped; null when the range has no width or no pair is left. The result stays between 0 and 100. */
export function calculate_nmae_percent(actual: ArrayLike<number>, predicted: ArrayLike<number>, range: user_score_range): number | null {
  const range_width = range.max - range.min;
  if (Number.isNaN(range_width) || range_width <= 0) {
    return null;
  }
  let error_sum = 0;
  let compared_count = 0;
  const pair_count = Math.min(actual.length, predicted.length);
  for (let index = 0; index < pair_count; index += 1) {
    const actual_score = number_at(actual, index);
    const predicted_score = number_at(predicted, index);
    if (actual_score > UNSCORED_SCORE && Number.isFinite(predicted_score)) {
      error_sum += Math.abs(actual_score - predicted_score) / range_width;
      compared_count += 1;
    }
  }
  if (compared_count === 0 || !Number.isFinite(error_sum)) {
    return null;
  }
  return Math.min(PERCENT_FULL, Math.max(0, (error_sum / compared_count) * PERCENT_FULL));
}
