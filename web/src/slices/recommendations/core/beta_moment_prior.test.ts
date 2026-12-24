import { describe, expect, it } from 'vitest';
import { beta_moment_prior } from './beta_moment_prior';
import type { beta_prior } from './beta_moment_prior';
import { MOMENT_PRIOR_SPREAD_FLOOR } from './beta_moment_prior_constants';
import { expect_close } from './density_test_support';

const TRIALS_PER_ITEM = 4;
const SUCCESSES_OF_BUSY_ITEM = 4;
const SUCCESSES_AT_MEAN_RATE = 2;
const SIX = 6;
const ONE_SIXTH = 1 / SIX;
const HALF = 0.5;
const QUARTER = 0.25;

function prior_of(successes: readonly number[], trials: readonly number[]): beta_prior {
  return beta_moment_prior(Float64Array.from(successes), Float64Array.from(trials));
}

function expect_prior(prior: beta_prior, pseudo_successes: number, pseudo_failures: number): void {
  expect_close(prior.pseudo_successes, pseudo_successes);
  expect_close(prior.pseudo_failures, pseudo_failures);
}

describe('beta_moment_prior', () => {
  // Two items with 4 trials each, 0 and 4 successes: mean rate 1/2, squares 2, spread 2/8 - (1/4 * 2) / 8 = 3/16, strength (1/4) / (3/16) - 1 = 1/3.
  it('fits the closed form prior on two items that differ strongly', () => {
    expect_prior(prior_of([0, SUCCESSES_OF_BUSY_ITEM], [TRIALS_PER_ITEM, TRIALS_PER_ITEM]), ONE_SIXTH, ONE_SIXTH);
  });

  it('skips items without trials', () => {
    expect_prior(prior_of([0, SUCCESSES_OF_BUSY_ITEM, 0], [TRIALS_PER_ITEM, TRIALS_PER_ITEM, 0]), ONE_SIXTH, ONE_SIXTH);
  });

  it('floors the spread when every item has the mean rate, which makes the prior very strong', () => {
    const strength = QUARTER / MOMENT_PRIOR_SPREAD_FLOOR - 1;
    expect_prior(prior_of([SUCCESSES_AT_MEAN_RATE, SUCCESSES_AT_MEAN_RATE], [TRIALS_PER_ITEM, TRIALS_PER_ITEM]), HALF * strength, HALF * strength);
  });

  it('gives one pseudo success and one pseudo failure when nothing was counted', () => {
    expect(prior_of([0, 0], [0, 0])).toEqual({ pseudo_successes: 1, pseudo_failures: 1 });
  });
});
