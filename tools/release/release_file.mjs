import { readFileSync } from 'node:fs';
import { next_release_record, parse_release_record_text, serialize_release_record } from './release_record.mjs';
import { replace_file_atomically } from './replace_file_atomically.mjs';

const RECORD_TEXT_ENCODING = 'utf8';

export function write_next_release_record(record_path, date) {
  const previous_record = parse_release_record_text(readFileSync(record_path, RECORD_TEXT_ENCODING));
  const next_record = next_release_record(previous_record, date);
  replace_file_atomically(record_path, serialize_release_record(next_record));
  return next_record;
}
