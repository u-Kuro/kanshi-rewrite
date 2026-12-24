import { density_valleys } from './density_valleys';
import { gaussian_kde } from './gaussian_kde';
import { kdi_transform } from './kdi_transform';
import { KDI_HALF } from './kdi_transform_constants';
import {
  KDI_DEFAULT_MAXIMUM_FIT_COUNT,
  KDI_DEFAULT_SEED,
  KDI_JITTER_AUTO,
  KDI_MAXIMUM_FIT_COUNT_MESSAGE,
  KDI_VALUES_EMPTY_MESSAGE,
  KDI_VALUES_NOT_FINITE_MESSAGE,
} from './kdi_valley_breaks_constants';
import { number_at } from './number_access';
import { create_seeded_random_generator, type seeded_random_generator } from './seeded_random_generator';

/** Automatic jitter, forced jitter or none. */
export type kdi_jitter_mode = typeof KDI_JITTER_AUTO | boolean;

export interface kdi_valley_break_options {
  readonly maximum_fit_count?: number;
  readonly seed?: number | bigint | null;
  readonly jitter?: kdi_jitter_mode;
}

interface resolved_valley_break_options {
  readonly maximum_fit_count: number;
  readonly seed: number | bigint | null;
  readonly jitter: kdi_jitter_mode;
}

/** A private copy of the values, so the caller's data is never touched. */
function finite_copy_of(values: ArrayLike<number>): Float64Array {
  if (values.length === 0) {
    throw new Error(KDI_VALUES_EMPTY_MESSAGE);
  }
  const copied_values = Float64Array.from(values);
  if (!copied_values.every((value) => Number.isFinite(value))) {
    throw new Error(KDI_VALUES_NOT_FINITE_MESSAGE);
  }
  return copied_values;
}

function resolved_options_of(options: kdi_valley_break_options): resolved_valley_break_options {
  const resolved_options = {
    maximum_fit_count: options.maximum_fit_count ?? KDI_DEFAULT_MAXIMUM_FIT_COUNT,
    seed: options.seed === undefined ? KDI_DEFAULT_SEED : options.seed,
    jitter: options.jitter ?? KDI_JITTER_AUTO,
  };
  if (!Number.isInteger(resolved_options.maximum_fit_count) || resolved_options.maximum_fit_count < 1) {
    throw new Error(KDI_MAXIMUM_FIT_COUNT_MESSAGE);
  }
  return resolved_options;
}

/** The distinct values in ascending order. */
function sorted_unique_values_of(values: Float64Array): Float64Array {
  const sorted_values = values.slice().sort();
  let unique_count = 1;
  for (let index = 1; index < sorted_values.length; index += 1) {
    const current_value = number_at(sorted_values, index);
    if (current_value !== number_at(sorted_values, unique_count - 1)) {
      sorted_values[unique_count] = current_value;
      unique_count += 1;
    }
  }
  return sorted_values.subarray(0, unique_count);
}

/** How many distinct values lie below the cut (a binary search for the first one that does not). */
function distinct_values_below(sorted_unique_values: Float64Array, cut: number): number {
  let low_index = 0;
  let high_index = sorted_unique_values.length;
  while (low_index < high_index) {
    const middle_index = Math.floor((low_index + high_index) * KDI_HALF);
    if (number_at(sorted_unique_values, middle_index) < cut) {
      low_index = middle_index + 1;
    } else {
      high_index = middle_index;
    }
  }
  return low_index;
}

function sampled_values_of(values: Float64Array, generator: seeded_random_generator, sample_size: number): Float64Array {
  return Float64Array.from(generator.choice(values.length, sample_size), (index) => number_at(values, index));
}

function all_equal(values: Float64Array): boolean {
  const first_value = number_at(values, 0);
  return values.every((value) => value === first_value);
}

/** Uniform noise in [-0.5, 0.5), added when asked for or, in automatic mode, when every value is a whole number. */
function jittered_when_needed(fit_values: Float64Array, generator: seeded_random_generator, jitter: kdi_jitter_mode): Float64Array {
  const is_jitter_needed = jitter === KDI_JITTER_AUTO ? fit_values.every((value) => Number.isInteger(value)) : jitter;
  return is_jitter_needed ? fit_values.map((value) => value + (-KDI_HALF + generator.random())) : fit_values;
}

/** Keeps one cut per gap between neighbouring distinct values, so no cluster is empty. */
function one_cut_per_gap(cuts: Float64Array, sorted_unique_values: Float64Array): number[] {
  const kept_cuts: number[] = [];
  let previous_gap = -1;
  for (const cut of cuts) {
    const gap = distinct_values_below(sorted_unique_values, cut);
    if (gap !== previous_gap && gap > 0 && gap < sorted_unique_values.length) {
      kept_cuts.push(cut);
    }
    previous_gap = gap;
  }
  return kept_cuts;
}

/**
 * Sorted boundaries between the clusters of the values (valleys of a kernel density estimate of their smoothed quantile transform); empty means one cluster.
 * With jitter the boundaries are in jittered units: a whole number k covers [k - 0.5, k + 0.5), so the cluster of k is the count of breaks at or below k.
 * Without jitter a value equal to a boundary joins the left cluster: the cluster of v is the count of breaks below v.
 */
export function kdi_valley_breaks(values: ArrayLike<number>, options: kdi_valley_break_options = {}): Float64Array {
  const all_values = finite_copy_of(values);
  const { maximum_fit_count, seed, jitter } = resolved_options_of(options);
  const generator = create_seeded_random_generator(seed);
  const sampled_fit_values = all_values.length > maximum_fit_count ? sampled_values_of(all_values, generator, maximum_fit_count) : all_values;
  if (all_equal(sampled_fit_values)) {
    return new Float64Array(0);
  }
  const { transformed, inverse } = kdi_transform(jittered_when_needed(sampled_fit_values, generator, jitter));
  const { grid_points, density_values } = gaussian_kde(transformed);
  const cuts = Float64Array.from(density_valleys(density_values), (valley_index) => inverse(number_at(grid_points, valley_index))).sort();
  return Float64Array.from(one_cut_per_gap(cuts, sorted_unique_values_of(all_values)));
}
