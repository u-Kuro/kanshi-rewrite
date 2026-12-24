import * as valibot from 'valibot';
import { read_versioned_record, write_versioned_record } from '../../../kernel';
import type { key_value_storage } from '../../../kernel';
import { color_scheme_schema } from './color_scheme_entry';
import type { color_scheme } from './color_scheme_entry';
import { FIRST_PAINT_FORMAT_VERSION, FIRST_PAINT_STORAGE_KEY } from './settings_storage_constants';

const first_paint_record_schema = valibot.object({
  format_version: valibot.literal(FIRST_PAINT_FORMAT_VERSION),
  color_scheme: color_scheme_schema,
});

export type first_paint_record = valibot.InferOutput<typeof first_paint_record_schema>;

/** Returns the cached record, or undefined when it cannot be trusted. Never decides behavior. */
export function read_first_paint_cache(first_paint_storage: key_value_storage): first_paint_record | undefined {
  return read_versioned_record(first_paint_storage, FIRST_PAINT_STORAGE_KEY, first_paint_record_schema);
}

/** Best effort: the database stays the source of truth. */
export function write_first_paint_cache(first_paint_storage: key_value_storage, chosen_color_scheme: color_scheme): boolean {
  const record_to_cache: first_paint_record = { format_version: FIRST_PAINT_FORMAT_VERSION, color_scheme: chosen_color_scheme };
  return write_versioned_record(first_paint_storage, FIRST_PAINT_STORAGE_KEY, record_to_cache);
}
