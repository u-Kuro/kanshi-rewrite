import { DISTINCT_VALUES_EMPTY_MESSAGE, DISTINCT_VALUES_NOT_A_NUMBER_MESSAGE } from './distinct_value_counts_constants';
import { number_at } from './number_access';

/** The distinct values in ascending order and how many times each one occurs, in the same order. */
export interface distinct_value_counts_result {
  readonly values: Float64Array;
  readonly counts: Int32Array;
}

/** A sorted private copy of the values, so the caller's data is never touched. */
function sorted_copy_of(counted_values: ArrayLike<number>): Float64Array {
  if (counted_values.length === 0) {
    throw new Error(DISTINCT_VALUES_EMPTY_MESSAGE);
  }
  const ascending_values = Float64Array.from(counted_values);
  if (ascending_values.some((counted_value) => Number.isNaN(counted_value))) {
    throw new Error(DISTINCT_VALUES_NOT_A_NUMBER_MESSAGE);
  }
  return ascending_values.sort();
}

/** The position in the sorted values where each run of equal values starts, then the length as a closing end marker. */
function run_starts_of(ascending_values: Float64Array): number[] {
  const run_starts = [0];
  for (let position = 1; position < ascending_values.length; position += 1) {
    if (number_at(ascending_values, position) !== number_at(ascending_values, position - 1)) {
      run_starts.push(position);
    }
  }
  run_starts.push(ascending_values.length);
  return run_starts;
}

/** Port of the old uniqueCounts for plain numbers: the old text, date, bigint and one-column inputs were never used by any caller. */
export function distinct_value_counts(values: ArrayLike<number>): distinct_value_counts_result {
  const ascending_values = sorted_copy_of(values);
  const run_starts = run_starts_of(ascending_values);
  const first_positions = run_starts.slice(0, -1);
  return {
    values: Float64Array.from(first_positions, (first_position) => number_at(ascending_values, first_position)),
    counts: Int32Array.from(first_positions, (first_position, run) => number_at(run_starts, run + 1) - first_position),
  };
}
