import { number_at } from './number_access';
import { HALVES_PER_WHOLE } from './math_constants';

/** 1 + the number of smaller values: tied values share their lowest rank (old rankMin). The values are finite numbers; the input stays as it is. */
export function rank_minimum(values: Float64Array): Float64Array {
  const sorted_values = Float64Array.from(values).sort();
  return values.map((value) => {
    let first_position = 0;
    let end_position = sorted_values.length;
    while (first_position < end_position) {
      const middle_position = Math.floor((first_position + end_position) / HALVES_PER_WHOLE);
      if (number_at(sorted_values, middle_position) < value) {
        first_position = middle_position + 1;
      } else {
        end_position = middle_position;
      }
    }
    return first_position + 1;
  });
}
