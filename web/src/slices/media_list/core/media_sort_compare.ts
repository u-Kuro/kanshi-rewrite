import { SORT_DIRECTION_ASCENDING } from '../../../kernel';
import type { media_sort_choice, media_sort_direction } from '../../../kernel';
import { SORT_CHAINS } from './media_sort_chains';
import type { media_sort_values } from './media_sort_values';

export type { media_sort_choice, media_sort_direction } from '../../../kernel';

function is_known_number(candidate_number: number | null): candidate_number is number {
  return candidate_number !== null && Number.isFinite(candidate_number);
}

/** The sooner number goes first for the direction; a missing or non-finite number goes last in both directions. 0 means these two numbers do not decide. */
function compare_numbers_missing_last(first_number: number | null, second_number: number | null, sort_direction: media_sort_direction): number {
  if (!is_known_number(first_number) || !is_known_number(second_number)) {
    return Number(!is_known_number(first_number)) - Number(!is_known_number(second_number));
  }
  return sort_direction === SORT_DIRECTION_ASCENDING ? first_number - second_number : second_number - first_number;
}

/** Negative when the first media goes first. The chain of the sort key decides; when every number ties the result is 0 and the stable sort keeps the input order (D-Q17, no final tie-break). */
export function compare_media_sort_values(sort_choice: media_sort_choice, first_values: media_sort_values, second_values: media_sort_values): number {
  for (const chained_value_name of SORT_CHAINS[sort_choice.sort_key]) {
    const chained_order = compare_numbers_missing_last(first_values[chained_value_name], second_values[chained_value_name], sort_choice.sort_direction);
    if (chained_order !== 0) {
      return chained_order;
    }
  }
  return 0;
}
