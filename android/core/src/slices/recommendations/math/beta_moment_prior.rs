//! The Beta prior of rates, fitted by moments in closed form (`beta_moment_prior.ts`).
use super::NEGLIGIBLE_NUMBER;

/// The spread of the item rates never goes below this, so that the prior strength stays finite.
pub const MOMENT_PRIOR_SPREAD_FLOOR: f64 = NEGLIGIBLE_NUMBER;
/// The prior strength, in pseudo counts, never goes below this.
const MOMENT_PRIOR_STRENGTH_FLOOR: f64 = 1e-3;

/// A Beta prior as the successes and failures it pretends to have seen.
#[derive(Clone, Copy, Debug)]
pub struct BetaPrior {
    pub pseudo_successes: f64,
    pub pseudo_failures: f64,
}

/// What counting nothing leaves.
const UNINFORMED_PRIOR: BetaPrior = BetaPrior {
    pseudo_successes: 1.0,
    pseudo_failures: 1.0,
};

/// The prior of the rates successes / trials over the items.
///
/// # Panics
/// The two lists differ in length.
#[must_use]
pub fn beta_moment_prior(successes: &[f64], trials: &[f64]) -> BetaPrior {
    assert_eq!(
        successes.len(),
        trials.len(),
        "every item needs its successes and its trials"
    );
    let mut total_successes = 0.0;
    let mut total_trials = 0.0;
    for (item_successes, item_trials) in successes.iter().zip(trials) {
        total_successes += item_successes;
        total_trials += item_trials;
    }
    if total_trials <= 0.0 {
        return UNINFORMED_PRIOR;
    }
    let mean_rate = total_successes / total_trials;
    let mut squares = 0.0;
    let mut counted_items = 0_u32;
    for (item_successes, item_trials) in successes.iter().zip(trials) {
        if *item_trials > 0.0 {
            squares += item_trials * (item_successes / item_trials - mean_rate).powi(2);
            counted_items += 1;
        }
    }
    let spread = (squares / total_trials - (mean_rate * (1.0 - mean_rate) * f64::from(counted_items)) / total_trials)
        .max(MOMENT_PRIOR_SPREAD_FLOOR);
    let strength = ((mean_rate * (1.0 - mean_rate)) / spread - 1.0).max(MOMENT_PRIOR_STRENGTH_FLOOR);
    BetaPrior {
        pseudo_successes: mean_rate * strength,
        pseudo_failures: (1.0 - mean_rate) * strength,
    }
}
