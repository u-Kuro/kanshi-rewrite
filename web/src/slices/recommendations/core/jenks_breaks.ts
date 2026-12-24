import { distinct_value_counts } from './distinct_value_counts';
import { make_levels_contiguous } from './contiguous_levels';
import { jenks_count_levels } from './jenks_count_levels';
import {
  FLOAT_BIT_PATTERN_STEP,
  JENKS_COUNT_MISSING_MESSAGE,
  JENKS_DEFAULT_TARGET,
  JENKS_NOT_FINITE_MESSAGE,
  JENKS_TARGET_MESSAGE,
  MIDPOINT_HALF,
} from './jenks_breaks_constants';
import { number_at } from './number_access';

/** The largest float below a finite value (np.nextafter towards minus infinity). */
function next_float_down(finite_value: number): number {
  if (finite_value === 0) {
    return -Number.MIN_VALUE;
  }
  const bits_view = new DataView(new ArrayBuffer(Float64Array.BYTES_PER_ELEMENT));
  bits_view.setFloat64(0, finite_value);
  const bit_step = finite_value > 0 ? -FLOAT_BIT_PATTERN_STEP : FLOAT_BIT_PATTERN_STEP;
  bits_view.setBigUint64(0, bits_view.getBigUint64(0) + bit_step);
  return bits_view.getFloat64(0);
}

/** The middle of two floats; when their difference overflows, the sum of the halves is used instead. */
function midpoint_between(lower_value: number, upper_value: number): number {
  const midpoint = lower_value + (upper_value - lower_value) * MIDPOINT_HALF;
  return Number.isFinite(midpoint) ? midpoint : lower_value * MIDPOINT_HALF + upper_value * MIDPOINT_HALF;
}

function level_of_count_in(level_by_count: Map<number, number>, count: number): number {
  const level = level_by_count.get(count);
  if (level === undefined) {
    throw new RangeError(JENKS_COUNT_MISSING_MESSAGE);
  }
  return level;
}

/** Levels by frequency (0 = rarest), old logCountJenks: values with the same count share a level and values of one level need not be neighbours. */
function frequency_levels_of(counts: Int32Array, target: number): Int32Array {
  const ascending_counts = Int32Array.from(counts).sort();
  const distinct_counts: number[] = [];
  const count_weights: number[] = [];
  for (const count of ascending_counts) {
    if (count === distinct_counts.at(-1)) {
      const last_weight_index = count_weights.length - 1;
      count_weights[last_weight_index] = number_at(count_weights, last_weight_index) + 1;
    } else {
      distinct_counts.push(count);
      count_weights.push(1);
    }
  }
  if (distinct_counts.length <= 1) {
    return new Int32Array(counts.length);
  }
  const level_by_distinct_count = jenks_count_levels(distinct_counts, count_weights, target);
  const level_by_count = new Map<number, number>();
  distinct_counts.forEach((distinct_count, distinct_index) => {
    level_by_count.set(distinct_count, number_at(level_by_distinct_count, distinct_index));
  });
  return Int32Array.from(counts, (count) => level_of_count_in(level_by_count, count));
}

/** One boundary wherever the level changes between neighbouring values: the midpoint, kept inside [left value, the float just below the right value]. */
function boundaries_between_levels(ascending_values: Float64Array, levels_by_value: Int32Array): Float64Array {
  const boundaries: number[] = [];
  for (let gap_index = 1; gap_index < ascending_values.length; gap_index += 1) {
    if (number_at(levels_by_value, gap_index) !== number_at(levels_by_value, gap_index - 1)) {
      const lower_value = number_at(ascending_values, gap_index - 1);
      const upper_value = number_at(ascending_values, gap_index);
      boundaries.push(Math.min(Math.max(midpoint_between(lower_value, upper_value), lower_value), next_float_down(upper_value)));
    }
  }
  return Float64Array.from(boundaries);
}

/**
 * Port of the old contiguousLogCountJenksBreaks for plain numbers: the sorted boundaries (midpoints) between value ranges of different frequency.
 * A boundary belongs to the left range, so the range of a value is the number of boundaries below it.
 * The old bigint, boolean and text inputs and its precision check were never used by a caller, and distinct sorted floats always pass that check.
 */
export function contiguous_log_count_jenks_breaks(values: ArrayLike<number>, target: number = JENKS_DEFAULT_TARGET): Float64Array {
  if (!(target > 0 && target <= 1)) {
    throw new Error(JENKS_TARGET_MESSAGE);
  }
  const distinct = distinct_value_counts(values);
  if (!distinct.values.every((distinct_value) => Number.isFinite(distinct_value))) {
    throw new Error(JENKS_NOT_FINITE_MESSAGE);
  }
  const contiguous_levels = make_levels_contiguous(distinct.counts, frequency_levels_of(distinct.counts, target));
  return boundaries_between_levels(distinct.values, contiguous_levels);
}
