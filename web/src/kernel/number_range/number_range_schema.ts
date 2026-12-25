import * as valibot from 'valibot';
import { finite_number_schema } from '../contracts/contract_primitives';
import { NUMBER_BOUND_MODES, NUMBER_SPAN_MODES } from './number_range_constants';

const LOWER_EDGE_ABOVE_UPPER_EDGE_MESSAGE = 'the lower edge must not be above the upper edge';

/** Inside or outside two edges. The edges themselves match unless the span is exclusive. */
const number_span_schema = valibot.pipe(
  valibot.strictObject({
    mode: valibot.picklist(NUMBER_SPAN_MODES),
    lower_edge: finite_number_schema,
    upper_edge: finite_number_schema,
    is_exclusive: valibot.boolean(),
  }),
  valibot.check((number_span) => number_span.lower_edge <= number_span.upper_edge, LOWER_EDGE_ABOVE_UPPER_EDGE_MESSAGE),
);

/** One comparison against one edge. */
const number_bound_schema = valibot.strictObject({
  mode: valibot.picklist(NUMBER_BOUND_MODES),
  edge: finite_number_schema,
});

export const number_range_schema = valibot.variant('mode', [number_span_schema, number_bound_schema]);
export type number_range = valibot.InferOutput<typeof number_range_schema>;
export type number_span = valibot.InferOutput<typeof number_span_schema>;

export function is_number_span_mode(mode: number_range['mode']): mode is number_span['mode'] {
  return (NUMBER_SPAN_MODES as readonly number_range['mode'][]).includes(mode);
}

export function is_number_span(candidate_range: number_range): candidate_range is number_span {
  return is_number_span_mode(candidate_range.mode);
}
