import * as valibot from 'valibot';
import { non_empty_string_schema, safe_integer_at_least } from '../contracts/contract_primitives';

export const progress_report_schema = valibot.strictObject({
  message: non_empty_string_schema,
  estimated_remaining_milliseconds: valibot.nullable(safe_integer_at_least(0)),
});

export type progress_report = valibot.InferOutput<typeof progress_report_schema>;
