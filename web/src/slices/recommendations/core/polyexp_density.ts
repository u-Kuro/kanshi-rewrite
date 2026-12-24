import { number_at } from './number_access';
import { POLYEXP_DENSITY_FLOOR, POLYEXP_TERM_COUNT, POLYEXP_TERM_INDICES, SECOND_LAST_OFFSET } from './polyexp_density_constants';
import { for_each_kernel_term, kernel_coefficient_at } from './polyexp_kernel';

/** 1, base, base squared, and so on up to the highest degree, built by repeated multiplication so every double matches the old code. */
function consecutive_powers_of(base: number): Float64Array {
  const powers = new Float64Array(POLYEXP_TERM_COUNT);
  let power = 1;
  for (const term_index of POLYEXP_TERM_INDICES) {
    powers[term_index] = power;
    power *= base;
  }
  return powers;
}

/** A table of zeros with one row of one slot per degree for each row. */
function create_term_rows(row_count: number): Float64Array {
  return new Float64Array(POLYEXP_TERM_COUNT * row_count);
}

/** Where the row of a datum starts in a table made by create_term_rows. */
function row_offset_of(row_index: number): number {
  return POLYEXP_TERM_COUNT * row_index;
}

function decay_between(earlier_value: number, later_value: number, bandwidth: number): number {
  return Math.exp((earlier_value - later_value) / bandwidth);
}

/** Old L: for each datum, the decayed sum over it and every earlier datum of (-x) to each degree. */
function build_left_sums(sorted_data: Float64Array, bandwidth: number): Float64Array {
  const left_sums = create_term_rows(sorted_data.length);
  for (let datum_index = 0; datum_index < sorted_data.length; datum_index += 1) {
    const row_offset = row_offset_of(datum_index);
    const decay = datum_index > 0 ? decay_between(number_at(sorted_data, datum_index - 1), number_at(sorted_data, datum_index), bandwidth) : 0;
    const powers = consecutive_powers_of(-number_at(sorted_data, datum_index));
    for (const term_index of POLYEXP_TERM_INDICES) {
      const carried_sum = datum_index > 0 ? decay * number_at(left_sums, row_offset - POLYEXP_TERM_COUNT + term_index) : 0;
      left_sums[row_offset + term_index] = number_at(powers, term_index) + carried_sum;
    }
  }
  return left_sums;
}

/** Old R: for each datum, the decayed sum over every later datum of x to each degree. */
function build_right_sums(sorted_data: Float64Array, bandwidth: number): Float64Array {
  const right_sums = create_term_rows(sorted_data.length);
  for (let datum_index = sorted_data.length - SECOND_LAST_OFFSET; datum_index >= 0; datum_index -= 1) {
    const row_offset = row_offset_of(datum_index);
    const next_value = number_at(sorted_data, datum_index + 1);
    const decay = decay_between(number_at(sorted_data, datum_index), next_value, bandwidth);
    const powers = consecutive_powers_of(next_value);
    for (const term_index of POLYEXP_TERM_INDICES) {
      right_sums[row_offset + term_index] = decay * (number_at(powers, term_index) + number_at(right_sums, row_offset + POLYEXP_TERM_COUNT + term_index));
    }
  }
  return right_sums;
}

function kernel_total_at(point: number, forward_decay: number, row_offset: number, left_sums: Float64Array, right_sums: Float64Array, bandwidth: number): number {
  const backward_decay = Math.max(forward_decay, POLYEXP_DENSITY_FLOOR);
  const positive_powers = consecutive_powers_of(point);
  const negative_powers = consecutive_powers_of(-point);
  const bandwidth_powers = consecutive_powers_of(bandwidth);
  let total = 0;
  for_each_kernel_term((order, lower_degree) => {
    const upper_degree = order - lower_degree;
    const forward_part = number_at(positive_powers, upper_degree) * number_at(left_sums, row_offset + lower_degree) * forward_decay;
    const backward_part = (number_at(negative_powers, upper_degree) * number_at(right_sums, row_offset + lower_degree)) / backward_decay;
    total += (kernel_coefficient_at(order, lower_degree) * (forward_part + backward_part)) / number_at(bandwidth_powers, order);
  });
  return total;
}

function density_at_point(point: number, nearest_index: number, bandwidth: number, sorted_data: Float64Array, left_sums: Float64Array, right_sums: Float64Array): number {
  const forward_decay = decay_between(number_at(sorted_data, nearest_index), point, bandwidth);
  const row_offset = row_offset_of(nearest_index);
  const total = kernel_total_at(point, forward_decay, row_offset, left_sums, right_sums, bandwidth) / (sorted_data.length * bandwidth);
  return Number.isFinite(total) ? total : POLYEXP_DENSITY_FLOOR;
}

/**
 * Port of the old polyexpDensity: the density of sorted data at sorted points, in time proportional to data plus points.
 * The points are expected within the first and last datum. A point below every datum (or empty data) gets the floor, as the old NaN did.
 */
export function polyexp_density(sorted_data: Float64Array, sorted_points: Float64Array, bandwidth: number): Float64Array {
  const left_sums = build_left_sums(sorted_data, bandwidth);
  const right_sums = build_right_sums(sorted_data, bandwidth);
  const densities = new Float64Array(sorted_points.length);
  let data_count_not_above = 0;
  for (let point_index = 0; point_index < sorted_points.length; point_index += 1) {
    const point = number_at(sorted_points, point_index);
    while (data_count_not_above < sorted_data.length && number_at(sorted_data, data_count_not_above) <= point) {
      data_count_not_above += 1;
    }
    densities[point_index] = data_count_not_above === 0 ? POLYEXP_DENSITY_FLOOR : density_at_point(point, data_count_not_above - 1, bandwidth, sorted_data, left_sums, right_sums);
  }
  return densities;
}
