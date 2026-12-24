import { describe, expect, it } from 'vitest';
import { type container_manifest_line, container_manifest_line_schema } from '../contracts/container_manifest';
import * as valibot from 'valibot';
import { CONTAINER_KIND_INITIAL_DATA } from '../contracts/contract_constants';
import { LINE_FEED } from './container_constants';
import { CONTAINER_FAILURE_REASONS, type container_failure_reason, container_format_error } from './container_errors';
import { open_container } from './container_reader';
import type { container_record_line } from './container_record';
import { write_container_lines } from './container_writer';
import { split_utf8_lines } from './line_splitting';

const TOTAL_RECORD_COUNT = 1000;
const FIRST_KIND_COUNT = 600;
const FIRST_KIND = 'sample_entry';
const SECOND_KIND = 'sample_option';
const SAMPLE_COUNTS = { [FIRST_KIND]: FIRST_KIND_COUNT, [SECOND_KIND]: TOTAL_RECORD_COUNT - FIRST_KIND_COUNT };
const BYTE_CHUNK_SIZE = 7;
const WRITER_RELEASE_NUMBER = 202612181122;
const NEWER_FORMAT_VERSION = 2;
const UNKNOWN_KIND_WRITER_NUMBER = 12345;
const CUT_CHARACTER_COUNT = 12;
const DROPPED_LINE_COUNT = 5;
const BROKEN_UTF8_BYTE = 0xff;
const text_encoder = new TextEncoder();

function manifest_object(record_counts: Record<string, number>): Record<string, unknown> {
  return {
    kind: CONTAINER_KIND_INITIAL_DATA,
    format_version: 1,
    release_label: '2026.12.18.11.22',
    written_by_release_number: WRITER_RELEASE_NUMBER,
    record_counts,
  };
}

function build_manifest(record_counts: Record<string, number>): container_manifest_line {
  return valibot.parse(container_manifest_line_schema, manifest_object(record_counts));
}

function sample_records(): container_record_line[] {
  const records: container_record_line[] = [];
  for (let index = 0; index < TOTAL_RECORD_COUNT; index += 1) {
    const record_kind = index < FIRST_KIND_COUNT ? FIRST_KIND : SECOND_KIND;
    records.push({ record_kind, record: { record_number: index, title: `Title ${String(index)} アニメ` } });
  }
  return records;
}

function join_lines(line_texts: readonly string[]): string {
  return line_texts.map((line_text) => line_text + LINE_FEED).join('');
}

function* chunk_bytes(whole_bytes: Uint8Array, chunk_size: number): Generator<Uint8Array, void, undefined> {
  for (let start = 0; start < whole_bytes.length; start += chunk_size) {
    yield whole_bytes.subarray(start, start + chunk_size);
  }
}

async function read_records(text_body: string): Promise<container_record_line[]> {
  const opened = await open_container(split_utf8_lines(chunk_bytes(text_encoder.encode(text_body), BYTE_CHUNK_SIZE)));
  const collected: container_record_line[] = [];
  for await (const record_line of opened.records) {
    collected.push(record_line);
  }
  return collected;
}

async function collect_failure(text_body: string): Promise<container_format_error> {
  try {
    await read_records(text_body);
  } catch (caughtFailure) {
    if (caughtFailure instanceof container_format_error) {
      return caughtFailure;
    }
    throw caughtFailure;
  }
  throw new Error('the container was read without a ContainerFormatError');
}

interface rejection_case {
  readonly expected_reason: container_failure_reason;
  readonly description: string;
  readonly text_body: string;
  readonly expected_writer: number | undefined;
}

function rejection_case(expected_reason: container_failure_reason, description: string, text_body: string, expected_writer?: number): rejection_case {
  return { expected_reason, description, text_body, expected_writer };
}

const full_lines = [...write_container_lines(build_manifest(SAMPLE_COUNTS), sample_records())];
const first_kind_record: container_record_line = { record_kind: FIRST_KIND, record: { record_number: 0 } };
const second_kind_record: container_record_line = { record_kind: SECOND_KIND, record: { record_number: 1 } };

function counts_with_records(declared: Record<string, number>, records: readonly container_record_line[]): string {
  const manifest_text = JSON.stringify(manifest_object(declared));
  return join_lines([manifest_text, ...records.map((record_line) => JSON.stringify(record_line))]);
}

const rejection_cases: readonly rejection_case[] = [
  rejection_case(CONTAINER_FAILURE_REASONS.count_mismatch, 'a file cut after a whole line', join_lines(full_lines.slice(0, full_lines.length - DROPPED_LINE_COUNT))),
  rejection_case(CONTAINER_FAILURE_REASONS.invalid_record_line, 'a file cut in the middle of the last line', join_lines(full_lines).slice(0, -CUT_CHARACTER_COUNT)),
  rejection_case(CONTAINER_FAILURE_REASONS.count_mismatch, 'fewer records than declared', counts_with_records({ [FIRST_KIND]: 3 }, [first_kind_record])),
  rejection_case(CONTAINER_FAILURE_REASONS.count_mismatch, 'more records than declared', counts_with_records({ [FIRST_KIND]: 1 }, [first_kind_record, first_kind_record])),
  rejection_case(CONTAINER_FAILURE_REASONS.count_mismatch, 'a record kind that is not declared', counts_with_records({ [FIRST_KIND]: 1 }, [first_kind_record, second_kind_record])),
  rejection_case(CONTAINER_FAILURE_REASONS.invalid_record_line, 'a blank line between records', join_lines([JSON.stringify(manifest_object({ [FIRST_KIND]: 1 })), ''])),
  rejection_case(
    CONTAINER_FAILURE_REASONS.unknown_kind,
    'an unknown container kind',
    JSON.stringify({ ...manifest_object({}), kind: 'mystery', written_by_release_number: UNKNOWN_KIND_WRITER_NUMBER }),
    UNKNOWN_KIND_WRITER_NUMBER,
  ),
  rejection_case(
    CONTAINER_FAILURE_REASONS.unsupported_format_version,
    'a newer formatVersion',
    JSON.stringify({ ...manifest_object(SAMPLE_COUNTS), format_version: NEWER_FORMAT_VERSION }),
    WRITER_RELEASE_NUMBER,
  ),
  rejection_case(CONTAINER_FAILURE_REASONS.empty_container, 'an empty file', ''),
  rejection_case(CONTAINER_FAILURE_REASONS.invalid_manifest, 'a manifest line that is not JSON', join_lines(['{not json'])),
];

describe('container reader and writer', () => {
  it('round-trips 1,000 records read in 7-byte chunks, multi-byte text included', async () => {
    const source_records = sample_records();
    const read_back = await read_records(join_lines([...write_container_lines(build_manifest(SAMPLE_COUNTS), source_records)]));
    expect(read_back).toEqual(source_records);
  });

  it.each(rejection_cases)('rejects $description', async ({ expected_reason, text_body, expected_writer }) => {
    const failure = await collect_failure(text_body);
    expect(failure.reason).toBe(expected_reason);
    expect(failure.written_by_release_number).toBe(expected_writer);
  });

  it('rejects bytes that are not UTF-8', async () => {
    const broken_chunk = Uint8Array.of(BROKEN_UTF8_BYTE);
    await expect(open_container(split_utf8_lines([broken_chunk]))).rejects.toMatchObject({
      reason: CONTAINER_FAILURE_REASONS.invalid_encoding,
    });
  });

  it('refuses to write records that do not match the declared counts', () => {
    const wrong_counts = build_manifest({ [FIRST_KIND]: 2 });
    expect(() => [...write_container_lines(wrong_counts, [first_kind_record])]).toThrow(container_format_error);
  });
});
