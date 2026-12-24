import { is_number_in_range } from '../number_range/number_range_match';
import { NO_ITEMS, SET_ACTION_EXCLUDE, SET_MODE_ALL, SWITCH_STATE_YES } from './filter_condition_constants';
import type { number_condition, set_condition, switch_condition, text_condition } from './filter_condition_schema';
import { has_number_range, is_set_condition_off, is_switch_condition_off, is_text_condition_off } from './filter_condition_activity';
import { fold_search_text } from './search_folding';

function count_chosen_values_present(condition: set_condition, entry_values: readonly string[]): number {
  return condition.values.filter((chosen_value) => entry_values.includes(chosen_value)).length;
}

/**
 * An empty condition passes every entry. Include: at least one chosen value (every chosen value in mode all); a null never matches.
 * Exclude: none of the chosen values (the mode is not used); a null passes.
 */
export function matches_set_condition(condition: set_condition, entry_values: readonly string[] | null): boolean {
  if (is_set_condition_off(condition)) {
    return true;
  }
  if (entry_values === null) {
    return condition.action === SET_ACTION_EXCLUDE;
  }
  const present_count = count_chosen_values_present(condition, entry_values);
  if (condition.action === SET_ACTION_EXCLUDE) {
    return present_count === NO_ITEMS;
  }
  return condition.mode === SET_MODE_ALL ? present_count === condition.values.length : present_count > NO_ITEMS;
}

/** No range passes every entry. A missing number passes only with include_missing; NaN never matches an active range. */
export function matches_number_condition(condition: number_condition, entry_number: number | null): boolean {
  if (!has_number_range(condition)) {
    return true;
  }
  if (entry_number === null) {
    return condition.include_missing;
  }
  return is_number_in_range(condition.range, entry_number);
}

/** Any passes every entry. Yes and no each match only the value they name; a null matches only any. */
export function matches_switch_condition(condition: switch_condition, entry_flag: boolean | null): boolean {
  if (is_switch_condition_off(condition)) {
    return true;
  }
  return entry_flag === (condition.state === SWITCH_STATE_YES);
}

/** An empty needle passes every entry. Otherwise the text must contain the needle, both folded for search; a null never matches. */
export function matches_text_condition(condition: text_condition, entry_text: string | null): boolean {
  if (is_text_condition_off(condition)) {
    return true;
  }
  return entry_text !== null && fold_search_text(entry_text).includes(fold_search_text(condition.needle));
}
