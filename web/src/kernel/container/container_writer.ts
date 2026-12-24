import * as valibot from 'valibot';
import { type container_manifest_line, container_manifest_line_schema } from '../contracts/container_manifest';
import { assert_tally_matches_declared, create_record_tally, register_record } from './container_counting';
import type { container_record_line } from './container_record';

export interface serialized_container_record {
  readonly record_kind: string;
  /** The record as JSON text. */
  readonly record_text: string;
}

export type serialized_record_stream = Generator<serialized_container_record, void, undefined>;

// Yields the manifest line, then one line per record, without line feeds. The caller writes them to a
// temporary file and renames it only after this generator has finished, because the final counts are
// checked at the end and a mismatch throws.
export function* write_serialized_container_lines(
  manifest: container_manifest_line,
  records: Iterable<serialized_container_record>,
): Generator<string, void, undefined> {
  const checked_manifest = valibot.parse(container_manifest_line_schema, manifest);
  yield JSON.stringify(checked_manifest);
  const tally = create_record_tally();
  for (const { record_kind, record_text } of records) {
    register_record(checked_manifest.record_counts, tally, record_kind);
    yield `{"record_kind":${JSON.stringify(record_kind)},"record":${record_text}}`;
  }
  assert_tally_matches_declared(checked_manifest.record_counts, tally);
}

function* serialize_records(records: Iterable<container_record_line>): serialized_record_stream {
  for (const { record_kind, record } of records) {
    yield { record_kind, record_text: JSON.stringify(record) };
  }
}

export function write_container_lines(
  manifest: container_manifest_line,
  records: Iterable<container_record_line>,
): Generator<string, void, undefined> {
  return write_serialized_container_lines(manifest, serialize_records(records));
}
