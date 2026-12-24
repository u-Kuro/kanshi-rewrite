import { number_at } from './number_access';
import {
  EVENLY_SPACED_COUNT_MESSAGE,
  KNOWN_POINTS_MESSAGE,
  PAIRWISE_BLOCK_SIZE,
  PAIRWISE_SPLIT_MULTIPLE,
} from './numeric_array_math_constants';

function sequential_sum_of(values: Float64Array): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

/**
 * Port of the old sum: pairwise summation as numpy does it, so the rounding of every total matches numpy.
 * Up to one block is added one by one; a longer array is cut at half its length rounded down to a multiple of eight and both parts are added the same way.
 */
export function pairwise_sum_of(values: Float64Array): number {
  if (values.length <= PAIRWISE_BLOCK_SIZE) {
    return sequential_sum_of(values);
  }
  const half_length = values.length >> 1;
  const split_index = half_length - (half_length % PAIRWISE_SPLIT_MULTIPLE);
  return pairwise_sum_of(values.subarray(0, split_index)) + pairwise_sum_of(values.subarray(split_index));
}

/** Port of the old linspace: numpy.linspace with the end point included; the last value is the end value exactly. The count must be an integer of at least two. */
export function evenly_spaced_values(first_value: number, last_value: number, value_count: number): Float64Array {
  if (!Number.isInteger(value_count) || value_count <= 1) {
    throw new RangeError(`${EVENLY_SPACED_COUNT_MESSAGE}: ${String(value_count)}`);
  }
  const step = (last_value - first_value) / (value_count - 1);
  const values = new Float64Array(value_count);
  for (let index = 0; index < value_count; index += 1) {
    values[index] = index * step + first_value;
  }
  values[value_count - 1] = last_value;
  return values;
}

function assert_usable_known_points(known_x_values: Float64Array, known_y_values: Float64Array): void {
  if (known_x_values.length === 0 || known_x_values.length !== known_y_values.length) {
    throw new RangeError(
      `${KNOWN_POINTS_MESSAGE}: ${String(known_x_values.length)} x values and ${String(known_y_values.length)} y values`,
    );
  }
}

/** Binary search: the last index whose x is not above the query. Repeated x values give the right-most of them. */
function last_index_not_above(query_value: number, sorted_values: Float64Array): number {
  let lower_index = 0;
  let upper_index = sorted_values.length - 1;
  while (upper_index - lower_index > 1) {
    const middle_index = (lower_index + upper_index) >>> 1;
    if (number_at(sorted_values, middle_index) <= query_value) {
      lower_index = middle_index;
    } else {
      upper_index = middle_index;
    }
  }
  return lower_index;
}

/**
 * Port of the old interp: numpy.interp for one query point and ascending known x values. Below the first x it gives the first y, from the last x on the last y.
 * Known x values that are not numbers (a density that underflowed) or a query that is not a number give the first y, as the old code did.
 */
export function interpolated_value_at(query_value: number, known_x_values: Float64Array, known_y_values: Float64Array): number {
  assert_usable_known_points(known_x_values, known_y_values);
  const last_index = known_x_values.length - 1;
  if (query_value < number_at(known_x_values, 0)) {
    return number_at(known_y_values, 0);
  }
  if (query_value >= number_at(known_x_values, last_index)) {
    return number_at(known_y_values, last_index);
  }
  const lower_index = last_index_not_above(query_value, known_x_values);
  const lower_x = number_at(known_x_values, lower_index);
  if (!(query_value >= lower_x)) {
    return number_at(known_y_values, 0);
  }
  const lower_y = number_at(known_y_values, lower_index);
  if (query_value === lower_x) {
    return lower_y;
  }
  const upper_x = number_at(known_x_values, lower_index + 1);
  const upper_y = number_at(known_y_values, lower_index + 1);
  return ((upper_y - lower_y) / (upper_x - lower_x)) * (query_value - lower_x) + lower_y;
}

/** The arithmetic mean, summed pairwise as numpy does. */
export function mean_of(values: Float64Array): number {
  return pairwise_sum_of(values) / values.length;
}

/** Each value's squared distance from the given mean. */
export function squared_deviations_of(values: Float64Array, mean: number): Float64Array {
  return values.map((value) => (value - mean) * (value - mean));
}
