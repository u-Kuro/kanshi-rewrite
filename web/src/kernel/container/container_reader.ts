import * as valibot from 'valibot';
import { type container_manifest_line, container_header_schema, container_manifest_line_schema } from '../contracts/container_manifest';
import { CONTAINER_KINDS, SUPPORTED_CONTAINER_FORMAT_VERSIONS } from '../contracts/contract_constants';
import { assert_tally_matches_declared, create_record_tally, register_record } from './container_counting';
import { CONTAINER_FAILURE_REASONS, container_format_error, parse_json_text } from './container_errors';
import { type container_record_line, container_record_line_schema } from './container_record';

export interface opened_container {
  readonly manifest: container_manifest_line;
  // Yields every record, then checks the final counts against the manifest and throws on a difference.
  readonly records: AsyncGenerator<container_record_line, void, undefined>;
}

function parse_manifest_line(manifest_text: string): container_manifest_line {
  const manifest_json = parse_json_text(manifest_text, CONTAINER_FAILURE_REASONS.invalid_manifest);
  const header_result = valibot.safeParse(container_header_schema, manifest_json);
  if (!header_result.success) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.invalid_manifest, 'the manifest line has no readable kind, formatVersion and writtenByReleaseNumber');
  }
  const header = header_result.output;
  if (!CONTAINER_KINDS.some((known_kind) => known_kind === header.kind)) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.unknown_kind, `container kind ${header.kind} is not known`, header.written_by_release_number);
  }
  if (!SUPPORTED_CONTAINER_FORMAT_VERSIONS.some((supported_version) => supported_version === header.format_version)) {
    throw new container_format_error(
      CONTAINER_FAILURE_REASONS.unsupported_format_version,
      `container format version ${String(header.format_version)} is not supported`,
      header.written_by_release_number,
    );
  }
  const manifest_result = valibot.safeParse(container_manifest_line_schema, manifest_json);
  if (!manifest_result.success) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.invalid_manifest, 'the manifest line does not match the manifest contract', header.written_by_release_number);
  }
  return manifest_result.output;
}

function parse_record_line(record_text: string): container_record_line {
  const record_json = parse_json_text(record_text, CONTAINER_FAILURE_REASONS.invalid_record_line);
  const record_result = valibot.safeParse(container_record_line_schema, record_json);
  if (!record_result.success) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.invalid_record_line, 'a record line must hold recordKind and record');
  }
  return record_result.output;
}

async function* iterate_records(
  manifest: container_manifest_line,
  remaining_lines: AsyncIterable<string>,
): AsyncGenerator<container_record_line, void, undefined> {
  const tally = create_record_tally();
  for await (const record_text of remaining_lines) {
    const record_line = parse_record_line(record_text);
    register_record(manifest.record_counts, tally, record_line.record_kind);
    yield record_line;
  }
  assert_tally_matches_declared(manifest.record_counts, tally);
}

export async function open_container(lines: AsyncIterable<string>): Promise<opened_container> {
  const line_iterator = lines[Symbol.asyncIterator]();
  const first_line = await line_iterator.next();
  if (first_line.done === true) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.empty_container, 'the container has no manifest line');
  }
  const manifest = parse_manifest_line(first_line.value);
  const remaining_lines: AsyncIterable<string> = { [Symbol.asyncIterator]: () => line_iterator };
  return { manifest, records: iterate_records(manifest, remaining_lines) };
}
