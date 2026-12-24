import * as valibot from 'valibot';
import { read_versioned_record, safe_integer_at_least, write_versioned_record } from '../../../kernel';
import type { key_value_storage } from '../../../kernel';
import { UPDATE_HISTORY_FORMAT_VERSION, UPDATE_HISTORY_STORAGE_KEY } from './update_run_constants';

const update_history_record_schema = valibot.object({
  format_version: valibot.literal(UPDATE_HISTORY_FORMAT_VERSION),
  last_completed_milliseconds: safe_integer_at_least(0),
});

type update_history_record = valibot.InferOutput<typeof update_history_record_schema>;

export function read_last_completed_milliseconds(history_storage: key_value_storage): number | undefined {
  return read_versioned_record(history_storage, UPDATE_HISTORY_STORAGE_KEY, update_history_record_schema)?.last_completed_milliseconds;
}

export function write_last_completed_milliseconds(history_storage: key_value_storage, last_completed_milliseconds: number): boolean {
  const record_to_store: update_history_record = { format_version: UPDATE_HISTORY_FORMAT_VERSION, last_completed_milliseconds };
  return write_versioned_record(history_storage, UPDATE_HISTORY_STORAGE_KEY, record_to_store);
}
