import {
  NUMBER_RANGE_MODE_GREATER_OR_EQUAL,
  NUMBER_RANGE_MODE_GREATER_THAN,
  NUMBER_RANGE_MODE_INSIDE,
  NUMBER_RANGE_MODE_LESS_OR_EQUAL,
  NUMBER_RANGE_MODE_LESS_THAN,
} from './number_range_constants';
import { is_number_span, type number_range, type number_span } from './number_range_schema';

function is_number_in_span(number_span: number_span, candidate_number: number): boolean {
  if (candidate_number === number_span.lower_edge || candidate_number === number_span.upper_edge) {
    return !number_span.is_exclusive;
  }
  const is_between_edges = candidate_number > number_span.lower_edge && candidate_number < number_span.upper_edge;
  return number_span.mode === NUMBER_RANGE_MODE_INSIDE ? is_between_edges : !is_between_edges;
}

export function is_number_in_range(number_range: number_range, candidate_number: number): boolean {
  if (Number.isNaN(candidate_number)) {
    return false;
  }
  if (is_number_span(number_range)) {
    return is_number_in_span(number_range, candidate_number);
  }
  switch (number_range.mode) {
    case NUMBER_RANGE_MODE_GREATER_THAN:
      return candidate_number > number_range.edge;
    case NUMBER_RANGE_MODE_LESS_THAN:
      return candidate_number < number_range.edge;
    case NUMBER_RANGE_MODE_GREATER_OR_EQUAL:
      return candidate_number >= number_range.edge;
    case NUMBER_RANGE_MODE_LESS_OR_EQUAL:
      return candidate_number <= number_range.edge;
  }
}
