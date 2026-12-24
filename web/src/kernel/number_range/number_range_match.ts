import { NUMBER_RANGE_MODE_INSIDE } from './number_range_constants';
import type { number_range } from './number_range_schema';

export function is_number_in_range(number_range: number_range, candidate_number: number): boolean {
  if (Number.isNaN(candidate_number)) {
    return false;
  }
  const is_between_edges = candidate_number >= number_range.lower_edge && candidate_number <= number_range.upper_edge;
  return number_range.mode === NUMBER_RANGE_MODE_INSIDE ? is_between_edges : !is_between_edges;
}
