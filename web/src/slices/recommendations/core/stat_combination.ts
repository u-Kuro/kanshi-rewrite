import { STATISTIC_MAX, STATISTIC_MIN } from './stat_combination_constants';
import type { combination_statistic } from './stat_combination_constants';

/** The mean, minimum or maximum of the values that are not NaN; NaN when none is left (old combine). */
export function combine_values(values: Iterable<number>, statistic: combination_statistic): number {
  let total = 0;
  let counted_values = 0;
  let smallest = Number.NaN;
  let largest = Number.NaN;
  for (const value of values) {
    if (!Number.isNaN(value)) {
      total += value;
      counted_values += 1;
      smallest = Number.isNaN(smallest) || value < smallest ? value : smallest;
      largest = Number.isNaN(largest) || value > largest ? value : largest;
    }
  }
  if (statistic === STATISTIC_MIN) {
    return smallest;
  }
  if (statistic === STATISTIC_MAX) {
    return largest;
  }
  return counted_values === 0 ? Number.NaN : total / counted_values;
}
