import { describe, expect, it } from 'vitest';
import {
  CONTAINER_FAILURE_REASONS,
  CONTAINER_KIND_BACKUP,
  container_format_error,
  container_manifest_line_schema,
  create_gzip_byte_stream,
  create_stream_from_chunks,
  open_container,
  read_gzip_byte_chunks,
  split_utf8_lines,
  write_container_lines,
} from '../index';
import type { container_failure_reason, container_manifest_line, container_record_line, gzip_byte_chunk } from '../index';
import * as valibot from 'valibot';
import { GZIP_MAGIC_BYTES } from './container_constants';

const GZIP_SAMPLE_RECORD_COUNT = 1000;
const GZIP_SAMPLE_RECORD_KIND = 'gzip_sample_record';
const GZIP_SAMPLE_RELEASE_NUMBER = 202612181145;
const GZIP_CUT_OFF_BYTE_COUNT = 10;
const GZIP_BYTES_BEFORE_SOURCE_FAILURE = 100;
const GZIP_SOURCE_FAILURE_MESSAGE = 'simulated disk read failure';
const gzip_test_text_encoder = new TextEncoder();

interface read_back_container {
  readonly manifest: container_manifest_line;
  readonly records: container_record_line[];
}

interface rejected_input_case {
  readonly case_name: string;
  readonly build_chunks: () => readonly gzip_byte_chunk[];
  readonly expected_reason: container_failure_reason;
}

function build_gzip_sample_manifest(): container_manifest_line {
  return valibot.parse(container_manifest_line_schema, {
    kind: CONTAINER_KIND_BACKUP,
    format_version: 1,
    release_label: '2026.12.18.11.45',
    written_by_release_number: GZIP_SAMPLE_RELEASE_NUMBER,
    record_counts: { [GZIP_SAMPLE_RECORD_KIND]: GZIP_SAMPLE_RECORD_COUNT },
  });
}

function build_gzip_sample_records(): container_record_line[] {
  return Array.from({ length: GZIP_SAMPLE_RECORD_COUNT }, (_, record_index) => ({
    record_kind: GZIP_SAMPLE_RECORD_KIND,
    record: { record_index, title: `entry ${String(record_index)} 日本語` },
  }));
}

async function write_gzip_sample_bytes(): Promise<gzip_byte_chunk> {
  const gzip_stream = create_gzip_byte_stream(write_container_lines(build_gzip_sample_manifest(), build_gzip_sample_records()));
  return new Uint8Array(await new Response(gzip_stream).arrayBuffer());
}

async function read_back_gzip_container(compressed_stream: ReadableStream<gzip_byte_chunk>): Promise<read_back_container> {
  const opened_container = await open_container(split_utf8_lines(read_gzip_byte_chunks(compressed_stream)));
  const records: container_record_line[] = [];
  for await (const record_line of opened_container.records) {
    records.push(record_line);
  }
  return { manifest: opened_container.manifest, records };
}

async function find_failure_reason(reading_work: Promise<unknown>): Promise<container_failure_reason | undefined> {
  try {
    await reading_work;
  } catch (failure) {
    return failure instanceof container_format_error ? failure.reason : undefined;
  }
  return undefined;
}

const gzip_sample_bytes = await write_gzip_sample_bytes();

const REJECTED_INPUT_CASES: readonly rejected_input_case[] = [
  {
    case_name: 'a file that is not gzip',
    build_chunks: () => [gzip_test_text_encoder.encode('{"kind":"backup"}\n')],
    expected_reason: CONTAINER_FAILURE_REASONS.not_gzip,
  },
  {
    case_name: 'an empty file',
    build_chunks: () => [],
    expected_reason: CONTAINER_FAILURE_REASONS.not_gzip,
  },
  {
    case_name: 'a gzip file that is cut short',
    build_chunks: () => [gzip_sample_bytes.slice(0, gzip_sample_bytes.length - GZIP_CUT_OFF_BYTE_COUNT)],
    expected_reason: CONTAINER_FAILURE_REASONS.corrupt_gzip,
  },
];

describe('container gzip adapter', () => {
  it('round-trips a 1,000-record container through real gzip', async () => {
    expect([...gzip_sample_bytes.subarray(0, GZIP_MAGIC_BYTES.length)]).toEqual([...GZIP_MAGIC_BYTES]);
    const read_back = await read_back_gzip_container(create_stream_from_chunks([gzip_sample_bytes]));
    expect(read_back.manifest).toEqual(build_gzip_sample_manifest());
    expect(read_back.records).toEqual(build_gzip_sample_records());
  });

  it('reads every record when the two magic bytes arrive in separate chunks', async () => {
    const magic_byte_count = GZIP_MAGIC_BYTES.length;
    const separate_chunks = [gzip_sample_bytes.slice(0, 1), gzip_sample_bytes.slice(1, magic_byte_count), gzip_sample_bytes.slice(magic_byte_count)];
    const read_back = await read_back_gzip_container(create_stream_from_chunks(separate_chunks));
    expect(read_back.records).toHaveLength(GZIP_SAMPLE_RECORD_COUNT);
  });

  it.each(REJECTED_INPUT_CASES)('refuses $caseName with reason $expectedReason', async ({ build_chunks, expected_reason }) => {
    const failure_reason = await find_failure_reason(read_back_gzip_container(create_stream_from_chunks(build_chunks())));
    expect(failure_reason).toBe(expected_reason);
  });

  it('passes a failure of the source stream through unchanged', async () => {
    let is_first_pull = true;
    const failing_stream = new ReadableStream<gzip_byte_chunk>({
      pull(controller) {
        if (is_first_pull) {
          is_first_pull = false;
          controller.enqueue(gzip_sample_bytes.slice(0, GZIP_BYTES_BEFORE_SOURCE_FAILURE));
          return;
        }
        controller.error(new Error(GZIP_SOURCE_FAILURE_MESSAGE));
      },
    });
    await expect(read_back_gzip_container(failing_stream)).rejects.toThrow(GZIP_SOURCE_FAILURE_MESSAGE);
  });
});
