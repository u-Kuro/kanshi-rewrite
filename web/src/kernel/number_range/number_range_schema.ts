import * as valibot from 'valibot';
import { finite_number_schema } from '../contracts/contract_primitives';
import { NUMBER_RANGE_MODES } from './number_range_constants';

const LOWER_EDGE_ABOVE_UPPER_EDGE_MESSAGE = 'the lower edge must not be above the upper edge';

export const number_range_schema = valibot.pipe(
  valibot.strictObject({
    lower_edge: finite_number_schema,
    upper_edge: finite_number_schema,
    mode: valibot.picklist(NUMBER_RANGE_MODES),
  }),
  valibot.check((number_range) => number_range.lower_edge <= number_range.upper_edge, LOWER_EDGE_ABOVE_UPPER_EDGE_MESSAGE),
);
export type number_range = valibot.InferOutput<typeof number_range_schema>;
