import * as valibot from 'valibot';
import { MINIMUM_COUNT } from './media_entry_constants';
import { safe_integer_at_least, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';

export function safe_integer_between(lowest_allowed: number, highest_allowed: number) {
  return valibot.pipe(safe_integer_at_least(lowest_allowed), valibot.maxValue(highest_allowed));
}

/** The known texts of one AniList enum plus UNRECOGNIZED, so a text that AniList adds later is kept and not rejected. */
export function enum_or_unrecognized_schema<known_value extends string>(known_values: readonly known_value[]) {
  return valibot.picklist([...known_values, UNRECOGNIZED_ENUM_VALUE]);
}

export const non_negative_count_schema = safe_integer_at_least(MINIMUM_COUNT);
export const nullable_count_schema = valibot.nullable(non_negative_count_schema);
