import { PI_PER_TURN,
  KDE_BLOCK_SIZE,
  KDE_GRID_MARGIN,
  KDE_GRID_POINT_COUNT,
  KDE_LAST_GRID_INDEX,
  KDE_RECURRENCE_LIMIT,
  KDE_SPREAD_MESSAGE,
  KDE_UNDERFLOW_LIMIT,
} from './gaussian_kde_constants';
import { POLYEXP_BANDWIDTH_EXPONENT } from './polyexp_density_constants';
import { number_at } from './number_access';
import { KDI_HALF } from './kdi_transform_constants';
import { evenly_spaced_values, mean_of, pairwise_sum_of, squared_deviations_of } from './numeric_array_math';

/** A density curve sampled on an evenly spaced grid (scipy gaussian_kde with Scott's bandwidth, evaluated the way the old worker did). */
export interface gaussian_kde_result {
  readonly grid_points: Float64Array;
  readonly density_values: Float64Array;
}

interface kernel_density_setup {
  readonly grid_points: Float64Array;
  readonly bandwidth: number;
  readonly normaliser: number;
  readonly step_in_bandwidths: number;
  readonly step_decay: number;
}

/** Scott's rule: the sample standard deviation (divisor n - 1) times n to the power of minus one fifth. */
function scott_bandwidth_of(sample_values: Float64Array): number {
  const sample_count = sample_values.length;
  const squared_deviations = squared_deviations_of(sample_values, mean_of(sample_values));
  const variance = pairwise_sum_of(squared_deviations) / (sample_count - 1);
  if (Number.isNaN(variance) || variance <= 0) {
    throw new Error(KDE_SPREAD_MESSAGE);
  }
  return Math.sqrt(variance) * sample_count ** -POLYEXP_BANDWIDTH_EXPONENT;
}

function padded_grid_of(sample_values: Float64Array): Float64Array {
  let minimum = number_at(sample_values, 0);
  let maximum = minimum;
  for (const sample_value of sample_values) {
    minimum = Math.min(minimum, sample_value);
    maximum = Math.max(maximum, sample_value);
  }
  return evenly_spaced_values(minimum - KDE_GRID_MARGIN, maximum + KDE_GRID_MARGIN, KDE_GRID_POINT_COUNT);
}

function standardised_distance_of(setup: kernel_density_setup, grid_index: number, sample_value: number): number {
  return (number_at(setup.grid_points, grid_index) - sample_value) / setup.bandwidth;
}

function gaussian_kernel_at(distance: number): number {
  return Math.exp(-KDI_HALF * distance * distance);
}

function add_to_density_at(density_values: Float64Array, grid_index: number, addend: number): void {
  density_values[grid_index] = number_at(density_values, grid_index) + addend;
}

/** Adds one sample's kernel over a block by repeated multiplication: each term follows from the one before it, which is cheap and accurate away from underflow. */
function add_recurrence_terms(setup: kernel_density_setup, density_values: Float64Array, first_distance: number, block_start: number, block_end: number): void {
  const half_step = KDI_HALF * setup.step_in_bandwidths;
  let term = gaussian_kernel_at(first_distance);
  let term_ratio = Math.exp(-setup.step_in_bandwidths * (first_distance + half_step));
  for (let grid_index = block_start; grid_index < block_end; grid_index += 1) {
    add_to_density_at(density_values, grid_index, term * setup.normaliser);
    term *= term_ratio;
    term_ratio *= setup.step_decay;
  }
}

/** Near underflow every term is computed exactly, as scipy does. */
type block_accumulator<extra_parameters extends unknown[]> = (setup: kernel_density_setup, density_values: Float64Array, sample_value: number, block_start: number, ...extra: extra_parameters) => void;

const add_exact_terms: block_accumulator<[block_end: number]> = (setup, density_values, sample_value, block_start, block_end) => {
  for (let exact_index = block_start; exact_index < block_end; exact_index += 1) {
    const distance = standardised_distance_of(setup, exact_index, sample_value);
    add_to_density_at(density_values, exact_index, gaussian_kernel_at(distance) * setup.normaliser);
  }
};

const add_sample_to_block: block_accumulator<[]> = (setup, density_values, sample_value, block_start) => {
  const block_end = Math.min(block_start + KDE_BLOCK_SIZE, KDE_GRID_POINT_COUNT);
  const first_distance = standardised_distance_of(setup, block_start, sample_value);
  const last_distance = standardised_distance_of(setup, block_end - 1, sample_value);
  if (Math.abs(first_distance) < KDE_RECURRENCE_LIMIT && Math.abs(last_distance) < KDE_RECURRENCE_LIMIT) {
    add_recurrence_terms(setup, density_values, first_distance, block_start, block_end);
  } else if (first_distance < KDE_UNDERFLOW_LIMIT && last_distance > -KDE_UNDERFLOW_LIMIT) {
    add_exact_terms(setup, density_values, sample_value, block_start, block_end);
  }
};

/** Throws when the values have no usable spread (all equal, fewer than two, or not finite), as scipy does. */
export function gaussian_kde(sample_values: Float64Array): gaussian_kde_result {
  const bandwidth = scott_bandwidth_of(sample_values);
  const grid_points = padded_grid_of(sample_values);
  const grid_span = number_at(grid_points, KDE_LAST_GRID_INDEX) - number_at(grid_points, 0);
  const step_in_bandwidths = grid_span / KDE_LAST_GRID_INDEX / bandwidth;
  const setup: kernel_density_setup = {
    grid_points,
    bandwidth,
    normaliser: 1 / (Math.sqrt(PI_PER_TURN * Math.PI) * bandwidth * sample_values.length),
    step_in_bandwidths,
    step_decay: Math.exp(-step_in_bandwidths * step_in_bandwidths),
  };
  const density_values = new Float64Array(KDE_GRID_POINT_COUNT);
  for (const sample_value of sample_values) {
    for (let block_start = 0; block_start < KDE_GRID_POINT_COUNT; block_start += KDE_BLOCK_SIZE) {
      add_sample_to_block(setup, density_values, sample_value, block_start);
    }
  }
  return { grid_points, density_values };
}
