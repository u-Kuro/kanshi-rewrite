import { KDI_HALF } from './kdi_transform_constants';
import { number_at } from './number_access';

/** First index after the run of values equal to the one at first_index, never past the last interior index. */
function flat_run_end_of(curve_values: Float64Array, first_index: number): number {
  const bottom_value = number_at(curve_values, first_index);
  const last_interior_index = curve_values.length - 1;
  let run_end = first_index + 1;
  while (run_end < last_interior_index && number_at(curve_values, run_end) === bottom_value) {
    run_end += 1;
  }
  return run_end;
}

/** Interior local minima (scipy find_peaks of the negated curve); a flat bottom counts once, at its lower middle. */
export function density_valleys(curve_values: Float64Array): number[] {
  const valley_indices: number[] = [];
  for (let index = 1; index < curve_values.length - 1; index += 1) {
    const current_value = number_at(curve_values, index);
    if (current_value < number_at(curve_values, index - 1)) {
      const run_end = flat_run_end_of(curve_values, index);
      if (number_at(curve_values, run_end) > current_value) {
        valley_indices.push(Math.floor((index + run_end - 1) * KDI_HALF));
      }
    }
  }
  return valley_indices;
}
