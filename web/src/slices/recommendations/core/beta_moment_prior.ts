import { MOMENT_PRIOR_SPREAD_FLOOR, MOMENT_PRIOR_STRENGTH_FLOOR } from './beta_moment_prior_constants';
import { number_at } from './number_access';
import { SQUARE_EXPONENT } from './math_constants';

/** A Beta prior as the counts it stands for: the successes and the failures it pretends to have seen. */
export interface beta_prior {
  readonly pseudo_successes: number;
  readonly pseudo_failures: number;
}

/** What counting nothing leaves: one success and one failure. */
const UNINFORMED_PRIOR: beta_prior = { pseudo_successes: 1, pseudo_failures: 1 };

/** The Beta prior of the rates successes / trials over the items, fitted by moments in closed form (old momentPrior). */
export function beta_moment_prior(successes: Float64Array, trials: Float64Array): beta_prior {
  let total_successes = 0;
  let total_trials = 0;
  trials.forEach((item_trials, position) => {
    total_successes += number_at(successes, position);
    total_trials += item_trials;
  });
  if (total_trials <= 0) {
    return UNINFORMED_PRIOR;
  }
  const mean_rate = total_successes / total_trials;
  let squares = 0;
  let counted_items = 0;
  for (let position = 0; position < trials.length; position += 1) {
    const item_trials = number_at(trials, position);
    if (item_trials > 0) {
      squares += item_trials * (number_at(successes, position) / item_trials - mean_rate) ** SQUARE_EXPONENT;
      counted_items += 1;
    }
  }
  const spread = Math.max(squares / total_trials - (mean_rate * (1 - mean_rate) * counted_items) / total_trials, MOMENT_PRIOR_SPREAD_FLOOR);
  const strength = Math.max((mean_rate * (1 - mean_rate)) / spread - 1, MOMENT_PRIOR_STRENGTH_FLOOR);
  return { pseudo_successes: mean_rate * strength, pseudo_failures: (1 - mean_rate) * strength };
}
