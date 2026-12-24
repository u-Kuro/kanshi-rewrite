import { beta_moment_prior } from './beta_moment_prior';
import { ALL_PAIRS, LIFT_PRIOR, RANK_TIE_BREAK_WEIGHT } from './item_values_constants';
import type { list_evidence } from './list_evidence';
import { number_at } from './number_access';
import type { pair_entries } from './pair_entries';
import { rank_minimum } from './rank_minimum';
import { HALVES_PER_WHOLE } from './math_constants';

/** Which pairs a total reads: the strong pairs (true), the weak pairs (false) or every pair (null). A base that is not banded has one band, so every selection reads all of its pairs. */
export type pair_selection = boolean | null;

function pair_is_selected(entries: pair_entries, pair_position: number, selection: pair_selection): boolean {
  if (selection === ALL_PAIRS || entries.is_strong_pair === null) {
    return true;
  }
  return number_at(entries.is_strong_pair, pair_position) === (selection ? 1 : 0);
}

/** Per item, the total of a per title number over the selected pairs of the item (old ItemValues.sum). */
function totals_per_item(entries: pair_entries, numbers_per_row: ArrayLike<number>, selection: pair_selection): Float64Array {
  const totals = new Float64Array(entries.item_codes.size);
  entries.row_of_pair.forEach((row, pair_position) => {
    if (pair_is_selected(entries, pair_position, selection)) {
      const item_code = number_at(entries.item_code_of_pair, pair_position);
      totals[item_code] = number_at(totals, item_code) + number_at(numbers_per_row, row);
    }
  });
  return totals;
}

function cached_for_selection(cache: Map<pair_selection, Float64Array>, selection: pair_selection, compute: () => Float64Array): Float64Array {
  const known_numbers = cache.get(selection);
  if (known_numbers !== undefined) {
    return known_numbers;
  }
  const computed_numbers = compute();
  cache.set(selection, computed_numbers);
  return computed_numbers;
}

/**
 * The values of the items of one affinity base, one band at a time (old ItemValues): per item and band its lift, its affinity (the rank value) and
 * its taste (the item value a record lists). A band is computed when it is first asked for. Every item of the pool has values, because no item loses
 * all of its titles.
 */
export class item_values {
  /** Per item, its liked share over the mean liked share of the prior: 1 means as liked as the average item. */
  readonly liked_ratio_of_item: Float64Array;
  /** Per item, how many of its titles the list scored high (old ItemValues.liked): above 0 means a title of the item was scored high. */
  readonly liked_titles_of_item: Float64Array;
  private readonly liked_share_rank_of_item: Float64Array;
  private readonly entries: pair_entries;
  private readonly evidence: list_evidence;
  private readonly lift_cache = new Map<pair_selection, Float64Array>();
  private readonly taste_cache = new Map<pair_selection, Float64Array>();
  private readonly affinity_cache = new Map<pair_selection, Float64Array>();

  constructor(entries: pair_entries, evidence: list_evidence) {
    this.entries = entries;
    this.evidence = evidence;
    const fitted_titles = totals_per_item(entries, evidence.fitted, ALL_PAIRS);
    const liked_titles = totals_per_item(entries, evidence.high, ALL_PAIRS);
    this.liked_titles_of_item = liked_titles;
    const not_liked_titles = fitted_titles.map((count, item_code) => count - number_at(liked_titles, item_code));
    // the prior counts the not liked titles as its successes, so its failures stand for liked titles
    const prior = beta_moment_prior(not_liked_titles, fitted_titles);
    const prior_strength = prior.pseudo_successes + prior.pseudo_failures;
    const prior_liked_share = prior.pseudo_failures / prior_strength;
    this.liked_share_rank_of_item = rank_minimum(
      fitted_titles.map((count, item_code) => -((number_at(not_liked_titles, item_code) + prior.pseudo_successes) / (count + prior_strength))),
    );
    this.liked_ratio_of_item = fitted_titles.map((count, item_code) =>
      prior_liked_share > 0 ? (number_at(liked_titles, item_code) + prior.pseudo_failures) / (count + prior_strength) / prior_liked_share : 1,
    );
  }

  /** Per item, (picked + LIFT_PRIOR) / (expected + LIFT_PRIOR) in one band: above 1 means the list picked the titles of the item more than it leads to expect. */
  lift_of_band(selection: pair_selection): Float64Array {
    return cached_for_selection(this.lift_cache, selection, () => {
      const picked_titles = totals_per_item(this.entries, this.evidence.picked, selection);
      const expected_picks = totals_per_item(this.entries, this.evidence.expected_pick_share, selection);
      return picked_titles.map((count, item_code) => (count + LIFT_PRIOR) / (number_at(expected_picks, item_code) + LIFT_PRIOR));
    });
  }

  /** Per item, its item value L / (1 + L) in one band, with L = lift x liked ratio: from 0 to 1, where 0.5 is neutral. */
  taste_of_band(selection: pair_selection): Float64Array {
    return cached_for_selection(this.taste_cache, selection, () =>
      this.lift_of_band(selection).map((lift, item_code) => {
        const odds = lift * number_at(this.liked_ratio_of_item, item_code);
        return odds / (1 + odds);
      }),
    );
  }

  /** Per item, its place from 0 (worst) to 1 (best) among the items of one band, by its rank of lift and its rank of liked share. */
  affinity_of_band(selection: pair_selection): Float64Array {
    return cached_for_selection(this.affinity_cache, selection, () => {
      const lift_rank_of_item = rank_minimum(this.lift_of_band(selection));
      const blended_rank_of_item = lift_rank_of_item.map((lift_rank, item_code) => {
        const share_rank = number_at(this.liked_share_rank_of_item, item_code);
        return (lift_rank + share_rank) / HALVES_PER_WHOLE + Math.min(lift_rank, share_rank) * RANK_TIE_BREAK_WEIGHT;
      });
      const position_of_item = rank_minimum(blended_rank_of_item);
      const last_position = Math.max(position_of_item.length - 1, 1);
      return position_of_item.map((position) => (position - 1) / last_position);
    });
  }
}
