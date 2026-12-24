import * as valibot from 'valibot';
import { number_range_schema } from '../number_range/number_range_schema';
import {
  CONDITION_KIND_NUMBER,
  CONDITION_KIND_SET,
  CONDITION_KIND_SWITCH,
  CONDITION_KIND_TEXT,
  SET_ACTIONS,
  SET_MODES,
  SWITCH_STATES,
} from './filter_condition_constants';
import { non_empty_string_schema } from '../contracts/contract_primitives';

/** Include or exclude chosen values. The mode (any or all) decides an include; an exclude never uses it. */
export const set_condition_schema = valibot.strictObject({
  condition_kind: valibot.literal(CONDITION_KIND_SET),
  action: valibot.picklist(SET_ACTIONS),
  mode: valibot.picklist(SET_MODES),
  values: valibot.array(non_empty_string_schema),
});

/** An inner or outer range; no range means the condition is off. A missing number passes only when include_missing is on. */
export const number_condition_schema = valibot.strictObject({
  condition_kind: valibot.literal(CONDITION_KIND_NUMBER),
  range: valibot.nullable(number_range_schema),
  include_missing: valibot.boolean(),
});

export const switch_condition_schema = valibot.strictObject({
  condition_kind: valibot.literal(CONDITION_KIND_SWITCH),
  state: valibot.picklist(SWITCH_STATES),
});

/** Contains, ignoring letter case; an empty needle means the condition is off. */
export const text_condition_schema = valibot.strictObject({
  condition_kind: valibot.literal(CONDITION_KIND_TEXT),
  needle: valibot.string(),
});

export const filter_condition_schema = valibot.variant('condition_kind', [
  set_condition_schema,
  number_condition_schema,
  switch_condition_schema,
  text_condition_schema,
]);

export type set_condition = valibot.InferOutput<typeof set_condition_schema>;
export type number_condition = valibot.InferOutput<typeof number_condition_schema>;
export type switch_condition = valibot.InferOutput<typeof switch_condition_schema>;
export type text_condition = valibot.InferOutput<typeof text_condition_schema>;
export type filter_condition = valibot.InferOutput<typeof filter_condition_schema>;
