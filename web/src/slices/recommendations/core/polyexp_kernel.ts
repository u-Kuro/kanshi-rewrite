import { number_at } from './number_access';
import {
  POLYEXP_BANDWIDTH_EXPONENT,
  POLYEXP_BETA_DIVISOR,
  POLYEXP_FACTORIAL_COUNT,
  POLYEXP_TERM_COUNT,
  POLYEXP_TERM_INDICES,
  GAUSSIAN_ROUGHNESS_DIVISOR_FACTOR,
  POLYEXP_KERNEL_SIDES,
  POLYEXP_ROUGHNESS_DECAY_BASE,
  POLYEXP_VARIANCE_MOMENT_ORDER,
} from './polyexp_density_constants';
import { SQUARE_EXPONENT } from './math_constants';

function create_factorial_table(entry_count: number): Float64Array {
  const factorials = new Float64Array(entry_count);
  let running_product = 1;
  for (let index = 0; index < entry_count; index += 1) {
    running_product *= Math.max(index, 1);
    factorials[index] = running_product;
  }
  return factorials;
}

/** Old FACT: 0! to 8!. */
export const POLYEXP_FACTORIALS = create_factorial_table(POLYEXP_FACTORIAL_COUNT);

/** Old BETAS: the weight of each degree, 1 / degree! / divisor. */
export const POLYEXP_BETAS = Float64Array.from(
  POLYEXP_TERM_INDICES,
  (degree) => 1 / number_at(POLYEXP_FACTORIALS, degree) / POLYEXP_BETA_DIVISOR,
);

function binomial_coefficient(order: number, chosen: number): number {
  return number_at(POLYEXP_FACTORIALS, order) / (number_at(POLYEXP_FACTORIALS, chosen) * number_at(POLYEXP_FACTORIALS, order - chosen));
}

/** The degrees 0 up to and including the given degree. */
function degrees_through(highest_degree: number): readonly number[] {
  return POLYEXP_TERM_INDICES.slice(0, highest_degree + 1);
}

/** Visits every kernel term, order by order and within an order from degree 0 up: the order the old nested loops summed in. */
export function for_each_kernel_term(visit_term: (order: number, lower_degree: number) => void): void {
  for (const order of POLYEXP_TERM_INDICES) {
    for (const lower_degree of degrees_through(order)) {
      visit_term(order, lower_degree);
    }
  }
}

function create_kernel_coefficients(): Float64Array {
  const coefficients = new Float64Array(POLYEXP_TERM_COUNT * POLYEXP_TERM_COUNT);
  for_each_kernel_term((order, lower_degree) => {
    coefficients[POLYEXP_TERM_COUNT * order + lower_degree] = number_at(POLYEXP_BETAS, order) * binomial_coefficient(order, lower_degree);
  });
  return coefficients;
}

const POLYEXP_KERNEL_COEFFICIENTS = create_kernel_coefficients();

/** Old BETAS[order] * CHOOSE[order][lower_degree]. */
export function kernel_coefficient_at(order: number, lower_degree: number): number {
  return number_at(POLYEXP_KERNEL_COEFFICIENTS, POLYEXP_TERM_COUNT * order + lower_degree);
}

function factorial_weighted_sum(values: Float64Array, factorial_offset: number): number {
  let total = 0;
  for (const degree of POLYEXP_TERM_INDICES) {
    total += number_at(values, degree) * number_at(POLYEXP_FACTORIALS, degree + factorial_offset);
  }
  return total;
}

function create_bandwidth_scale(): number {
  const normaliser = POLYEXP_KERNEL_SIDES * factorial_weighted_sum(POLYEXP_BETAS, 0);
  const normalised_betas = Float64Array.from(POLYEXP_BETAS, (beta) => beta / normaliser);
  let roughness = 0;
  for (const left_degree of POLYEXP_TERM_INDICES) {
    for (const right_degree of POLYEXP_TERM_INDICES) {
      const degree_sum = left_degree + right_degree;
      roughness += ((number_at(normalised_betas, left_degree) * number_at(normalised_betas, right_degree)) / POLYEXP_ROUGHNESS_DECAY_BASE ** degree_sum) * number_at(POLYEXP_FACTORIALS, degree_sum);
    }
  }
  const variance = POLYEXP_KERNEL_SIDES * factorial_weighted_sum(normalised_betas, POLYEXP_VARIANCE_MOMENT_ORDER);
  return ((roughness / variance ** SQUARE_EXPONENT) * GAUSSIAN_ROUGHNESS_DIVISOR_FACTOR * Math.sqrt(Math.PI)) ** POLYEXP_BANDWIDTH_EXPONENT;
}

/** Old H_SCALE: the factor that turns a Gaussian bandwidth into the polyexp bandwidth. */
export const POLYEXP_BANDWIDTH_SCALE = create_bandwidth_scale();
