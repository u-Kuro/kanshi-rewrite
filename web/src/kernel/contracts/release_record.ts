import * as valibot from 'valibot';
import { release_label_schema, release_number_schema } from './contract_primitives';

export const release_record_schema = valibot.strictObject({
  release_label: release_label_schema,
  release_number: release_number_schema,
});
export type release_record = valibot.InferOutput<typeof release_record_schema>;

export function read_release_record(release_record_text: string): valibot.InferOutput<typeof release_record_schema> {
  return valibot.parse(release_record_schema, JSON.parse(release_record_text));
}
