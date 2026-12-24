import { JENKS_FIT_TOLERANCE, JENKS_NOISE_FACTOR } from './jenks_count_levels_constants';
import { number_at } from './number_access';

/** Running totals over the distinct counts in ascending order: entry n holds the total of the first n counts, so any range is a difference of two entries. */
interface count_prefix_sums {
  /** How many distinct values have each count, summed (old W). */
  readonly value_weight: Float64Array;
  /** The same weighted by ln(count) (old S) and by its square (old Q). */
  readonly log_sum: Float64Array;
  readonly log_square_sum: Float64Array;
  /** The sums weighted by item count, that is count times value weight (old I, IS and IQ). */
  readonly item_weight: Float64Array;
  readonly item_log_sum: Float64Array;
  readonly item_log_square_sum: Float64Array;
}

/** One layer of the dynamic programme: the best cost of splitting the first n counts into the layer's class count, and where its last class starts. */
interface programme_layer {
  readonly costs: Float64Array;
  readonly back_pointers: Int32Array;
}

function extend_prefix(prefix: Float64Array, entry: number, increment: number): void {
  prefix[entry + 1] = number_at(prefix, entry) + increment;
}

function build_prefix_sums(distinct_counts: ArrayLike<number>, count_weights: ArrayLike<number>): count_prefix_sums {
  const blank_prefix = (): Float64Array => new Float64Array(distinct_counts.length + 1);
  const sums: count_prefix_sums = {
    value_weight: blank_prefix(),
    log_sum: blank_prefix(),
    log_square_sum: blank_prefix(),
    item_weight: blank_prefix(),
    item_log_sum: blank_prefix(),
    item_log_square_sum: blank_prefix(),
  };
  for (let entry = 0; entry < distinct_counts.length; entry += 1) {
    const distinct_count = number_at(distinct_counts, entry);
    const log_count = Math.log(distinct_count);
    const value_weight = number_at(count_weights, entry);
    const item_weight = value_weight * distinct_count;
    extend_prefix(sums.value_weight, entry, value_weight);
    extend_prefix(sums.log_sum, entry, value_weight * log_count);
    extend_prefix(sums.log_square_sum, entry, value_weight * log_count * log_count);
    extend_prefix(sums.item_weight, entry, item_weight);
    extend_prefix(sums.item_log_sum, entry, item_weight * log_count);
    extend_prefix(sums.item_log_square_sum, entry, item_weight * log_count * log_count);
  }
  return sums;
}

function range_sum(prefix: Float64Array, range_start: number, range_end: number): number {
  return number_at(prefix, range_end) - number_at(prefix, range_start);
}

/** Old sse: the weighted squared distance of the ln(counts) in a range from their mean, by the sum of squares shortcut. */
function squared_error_of(sums: count_prefix_sums, range_start: number, range_end: number): number {
  const log_total = range_sum(sums.log_sum, range_start, range_end);
  return range_sum(sums.log_square_sum, range_start, range_end) - (log_total * log_total) / range_sum(sums.value_weight, range_start, range_end);
}

/** Old noise: the item-weighted variance sum of a range is within Poisson noise. */
function is_noise_only(sums: count_prefix_sums, range_start: number, range_end: number): boolean {
  const item_log_total = range_sum(sums.item_log_sum, range_start, range_end);
  const variance_sum = range_sum(sums.item_log_square_sum, range_start, range_end) - (item_log_total * item_log_total) / range_sum(sums.item_weight, range_start, range_end);
  return Math.max(variance_sum, 0) <= JENKS_NOISE_FACTOR * Math.max(range_sum(sums.value_weight, range_start, range_end) - 1, 1);
}

function all_classes_noise(sums: count_prefix_sums, class_starts: readonly number[], entry_total: number): boolean {
  return class_starts.every((class_start, class_index) => is_noise_only(sums, class_start, class_starts[class_index + 1] ?? entry_total));
}

/** Adds one class: for every end point the best start of the last class, given the best costs with one class fewer. */
function next_layer_of(sums: count_prefix_sums, previous_costs: Float64Array, class_count: number): programme_layer {
  const entry_total = previous_costs.length - 1;
  const costs = new Float64Array(entry_total + 1).fill(Infinity);
  const back_pointers = new Int32Array(entry_total + 1);
  for (let range_end = class_count; range_end <= entry_total; range_end += 1) {
    let best_cost = Infinity;
    let best_start = class_count - 1;
    for (let range_start = class_count - 1; range_start < range_end; range_start += 1) {
      const squared_error = squared_error_of(sums, range_start, range_end);
      const candidate_cost = number_at(previous_costs, range_start) + (squared_error < 0 ? 0 : squared_error);
      if (candidate_cost < best_cost) {
        best_cost = candidate_cost;
        best_start = range_start;
      }
    }
    costs[range_end] = best_cost;
    back_pointers[range_end] = best_start;
  }
  return { costs, back_pointers };
}

/** Walks the back pointers from the last layer to the first, giving the start of every class (the first one starts at 0). */
function class_starts_from(back_pointer_layers: readonly Int32Array[], entry_total: number): number[] {
  const starts_from_last: number[] = [];
  let range_end = entry_total;
  for (const back_pointers of back_pointer_layers.slice().reverse()) {
    range_end = number_at(back_pointers, range_end);
    starts_from_last.push(range_end);
  }
  return [0, ...starts_from_last.reverse()];
}

function levels_from_starts(class_starts: readonly number[], entry_total: number): Int32Array {
  const levels = new Int32Array(entry_total);
  for (const [class_index, class_start] of class_starts.entries()) {
    levels.fill(class_index, class_start);
  }
  return levels;
}

/**
 * Port of the old jenksLevels: exact 1-D k-means on ln(count), where distinct_counts are the sorted distinct counts and count_weights say how many values have each.
 * Classes are added until the goodness of variance fit reaches the target, or every class is within noise, or every count is its own class.
 * Returns the level of each distinct count (0 is the rarest).
 */
export function jenks_count_levels(distinct_counts: ArrayLike<number>, count_weights: ArrayLike<number>, target: number): Int32Array {
  const entry_total = distinct_counts.length;
  const sums = build_prefix_sums(distinct_counts, count_weights);
  let costs: Float64Array = new Float64Array(entry_total + 1);
  for (let range_end = 1; range_end <= entry_total; range_end += 1) {
    costs[range_end] = squared_error_of(sums, 0, range_end);
  }
  const total_cost = number_at(costs, entry_total);
  const back_pointer_layers: Int32Array[] = [];
  let class_starts = [0];
  while (
    number_at(costs, entry_total) > (1 - target) * total_cost + JENKS_FIT_TOLERANCE &&
    !all_classes_noise(sums, class_starts, entry_total) &&
    class_starts.length < entry_total
  ) {
    const layer = next_layer_of(sums, costs, class_starts.length + 1);
    costs = layer.costs;
    back_pointer_layers.push(layer.back_pointers);
    class_starts = class_starts_from(back_pointer_layers, entry_total);
  }
  return levels_from_starts(class_starts, entry_total);
}
