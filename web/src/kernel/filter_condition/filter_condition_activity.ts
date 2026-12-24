import {
  CONDITION_KIND_NUMBER,
  CONDITION_KIND_SET,
  CONDITION_KIND_SWITCH,
  FILTER_CHOICE_ANY,
  NO_ITEMS,
} from './filter_condition_constants';
import type { filter_condition, number_condition, set_condition, switch_condition, text_condition } from './filter_condition_schema';

// A condition that is off passes every entry. These four say when each kind is off, so the matchers and the activity check cannot drift apart.
export function is_set_condition_off(condition: set_condition): boolean {
  return condition.values.length === NO_ITEMS;
}

/** A type guard, so the number matcher can read the range without a null check of its own. */
export function has_number_range(condition: number_condition): condition is number_condition & { readonly range: NonNullable<number_condition['range']> } {
  return condition.range !== null;
}

export function is_switch_condition_off(condition: switch_condition): boolean {
  return condition.state === FILTER_CHOICE_ANY;
}

export function is_text_condition_off(condition: text_condition): boolean {
  return condition.needle.length === NO_ITEMS;
}

/** True when the condition filters something. A custom dislike whose condition is off must match nothing, not every entry. */
export function is_filter_condition_active(condition: filter_condition): boolean {
  // jscpd:ignore-start - different meaning: tests whether it filters
  if (condition.condition_kind === CONDITION_KIND_SET) {
    return !is_set_condition_off(condition);
  }
  if (condition.condition_kind === CONDITION_KIND_NUMBER) {
    return has_number_range(condition);
  }
  // jscpd:ignore-end
  if (condition.condition_kind === CONDITION_KIND_SWITCH) {
    return !is_switch_condition_off(condition);
  }
  return !is_text_condition_off(condition);
}
