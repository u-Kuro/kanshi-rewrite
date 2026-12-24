import * as valibot from 'valibot';
import { non_empty_string_schema } from '../contracts/contract_primitives';

// Record kinds are opaque strings here: the owning slice validates the record itself.
export const container_record_line_schema = valibot.strictObject({
  record_kind: non_empty_string_schema,
  record: valibot.unknown(),
});
export type container_record_line = valibot.InferOutput<typeof container_record_line_schema>;
