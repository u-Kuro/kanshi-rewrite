import { KDI_HALF, KDI_MINIMUM_VALUE_COUNT, KDI_QUANTILE_COUNT_LIMIT, KDI_VALUE_COUNT_MESSAGE } from './kdi_transform_constants';
import { number_at, positions_in_ascending_order } from './number_access';
import {
  evenly_spaced_values,
  interpolated_value_at,
  mean_of,
  pairwise_sum_of,
  squared_deviations_of,
} from './numeric_array_math';
import { polyexp_density } from './polyexp_density';
import { POLYEXP_BANDWIDTH_SCALE } from './polyexp_kernel';
import { HALVES_PER_WHOLE } from './math_constants';

/** Every value mapped into 0..1 by a smoothed quantile function, and the function that maps 0..1 back to values. */
export interface kdi_transform_result {
  readonly transformed: Float64Array;
  readonly inverse: (unit_value: number) => number;
}

interface cumulative_curve {
  readonly points: Float64Array;
  readonly probabilities: Float64Array;
}

interface quantile_tables {
  readonly levels: Float64Array;
  readonly quantiles: Float64Array;
  readonly mirrored_levels: Float64Array;
  readonly mirrored_quantiles: Float64Array;
}

function standard_deviation_of(values: Float64Array, mean: number): number {
  return Math.sqrt(pairwise_sum_of(squared_deviations_of(values, mean)) / values.length);
}

/** numpy.quantile with linear interpolation, written symmetrically as numpy does: from the lower neighbour below one half and from the upper neighbour above. */
function linear_quantile_at(sorted_values: Float64Array, unit_level: number): number {
  const last_index = sorted_values.length - 1;
  const position = unit_level * last_index;
  const lower_index = Math.floor(position);
  const fraction = position - lower_index;
  const lower_value = number_at(sorted_values, lower_index);
  const upper_value = number_at(sorted_values, Math.min(lower_index + 1, last_index));
  return fraction < KDI_HALF
    ? lower_value + (upper_value - lower_value) * fraction
    : upper_value - (upper_value - lower_value) * (1 - fraction);
}

/** The points where the density is evaluated: an even grid over the value range plus the quantiles of the values, sorted. */
function probe_points_for(sorted_centred: Float64Array, quantile_levels: Float64Array): Float64Array {
  const grid_start = number_at(sorted_centred, 0);
  const grid_end = number_at(sorted_centred, sorted_centred.length - 1);
  const probe_points = new Float64Array(KDI_QUANTILE_COUNT_LIMIT + quantile_levels.length);
  probe_points.set(evenly_spaced_values(grid_start, grid_end, KDI_QUANTILE_COUNT_LIMIT));
  quantile_levels.forEach((unit_level, level_index) => {
    probe_points[KDI_QUANTILE_COUNT_LIMIT + level_index] = linear_quantile_at(sorted_centred, unit_level);
  });
  return probe_points.sort();
}

/** The trapezoid-rule integral of the density, scaled so that it ends at 1. */
function normalised_cumulative_probabilities(points: Float64Array, densities: Float64Array): Float64Array {
  const probabilities = new Float64Array(points.length);
  for (let index = 1; index < points.length; index += 1) {
    const width = number_at(points, index) - number_at(points, index - 1);
    const density_sum = number_at(densities, index) + number_at(densities, index - 1);
    probabilities[index] = number_at(probabilities, index - 1) + (width * density_sum) / HALVES_PER_WHOLE;
  }
  const scale = 1 / number_at(probabilities, probabilities.length - 1);
  return probabilities.map((probability) => probability * scale);
}

function is_non_decreasing(numbers: Float64Array): boolean {
  for (let index = 1; index < numbers.length; index += 1) {
    if (number_at(numbers, index) < number_at(numbers, index - 1)) {
      return false;
    }
  }
  return true;
}

/** Rounding can give a slightly negative density, so the curve is sorted by probability first, as scipy interp1d does. */
function curve_sorted_by_probability(points: Float64Array, probabilities: Float64Array): cumulative_curve {
  const order = positions_in_ascending_order(probabilities);
  return {
    points: Float64Array.from(order, (index) => number_at(points, index)),
    probabilities: Float64Array.from(order, (index) => number_at(probabilities, index)),
  };
}

function minimum_and_maximum_of(values: Float64Array): { readonly minimum: number; readonly maximum: number } {
  let minimum = number_at(values, 0);
  let maximum = minimum;
  for (const value of values) {
    if (value < minimum) {
      minimum = value;
    }
    if (value > maximum) {
      maximum = value;
    }
  }
  return { minimum, maximum };
}

/** The value at every quantile level: levels outside the curve give the smallest or largest value, and the table never goes down. */
function quantile_table_from(values: Float64Array, quantile_levels: Float64Array, curve: cumulative_curve): Float64Array {
  const { minimum, maximum } = minimum_and_maximum_of(values);
  const lowest_probability = number_at(curve.probabilities, 0);
  const highest_probability = number_at(curve.probabilities, curve.probabilities.length - 1);
  const quantiles = quantile_levels.map((level) => {
    if (level < lowest_probability) {
      return minimum;
    }
    if (level > highest_probability) {
      return maximum;
    }
    return interpolated_value_at(level, curve.probabilities, curve.points);
  });
  for (let index = 1; index < quantiles.length; index += 1) {
    const previous_quantile = number_at(quantiles, index - 1);
    if (number_at(quantiles, index) < previous_quantile) {
      quantiles[index] = previous_quantile;
    }
  }
  return quantiles;
}

function negated_reversed(numbers: Float64Array): Float64Array {
  const last_index = numbers.length - 1;
  return numbers.map((_unused, index) => -number_at(numbers, last_index - index));
}

/** The mean of the forward and the mirrored interpolation, so the map is symmetric under negation. */
function unit_value_of(value: number, tables: quantile_tables): number {
  if (value === number_at(tables.quantiles, 0)) {
    return 0;
  }
  if (value === number_at(tables.quantiles, tables.quantiles.length - 1)) {
    return 1;
  }
  const forward = interpolated_value_at(value, tables.quantiles, tables.levels);
  const mirrored = interpolated_value_at(-value, tables.mirrored_quantiles, tables.mirrored_levels);
  return KDI_HALF * (forward - mirrored);
}

function value_of_unit(unit_value: number, tables: quantile_tables): number {
  if (unit_value === 0) {
    return number_at(tables.quantiles, 0);
  }
  if (unit_value === 1) {
    return number_at(tables.quantiles, tables.quantiles.length - 1);
  }
  return interpolated_value_at(unit_value, tables.levels, tables.quantiles);
}

/**
 * Port of the old kdiTransform (old readable lines 751-798). Fewer than two values throw a RangeError (the old code gave nonsense there).
 * The old code sorted with the default sort, which is numeric for typed arrays: the input here is always a Float64Array.
 */
export function kdi_transform(values: Float64Array): kdi_transform_result {
  if (values.length < KDI_MINIMUM_VALUE_COUNT) {
    throw new RangeError(`${KDI_VALUE_COUNT_MESSAGE}: ${String(values.length)}`);
  }
  const mean = mean_of(values);
  const centred_values = values.map((value) => value - mean);
  const sorted_centred = centred_values.slice().sort();
  const quantile_levels = evenly_spaced_values(0, 1, Math.min(KDI_QUANTILE_COUNT_LIMIT, values.length));
  const probe_points = probe_points_for(sorted_centred, quantile_levels);
  const densities = polyexp_density(sorted_centred, probe_points, standard_deviation_of(values, mean) * POLYEXP_BANDWIDTH_SCALE);
  const shifted_points = probe_points.map((point) => point + mean);
  const probabilities = normalised_cumulative_probabilities(shifted_points, densities);
  const curve = is_non_decreasing(probabilities)
    ? { points: shifted_points, probabilities }
    : curve_sorted_by_probability(shifted_points, probabilities);
  const quantiles = quantile_table_from(values, quantile_levels, curve);
  const tables: quantile_tables = {
    levels: quantile_levels,
    quantiles,
    mirrored_levels: negated_reversed(quantile_levels),
    mirrored_quantiles: negated_reversed(quantiles),
  };
  return {
    transformed: centred_values.map((centred_value) => unit_value_of(centred_value + mean, tables)),
    inverse: (unit_value) => value_of_unit(unit_value, tables),
  };
}
