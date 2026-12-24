import { GZIP_FORMAT_LABEL, GZIP_MAGIC_BYTES, LINE_FEED } from './container_constants';
import { CONTAINER_FAILURE_REASONS, container_format_error } from './container_errors';

export type gzip_byte_chunk = Uint8Array<ArrayBuffer>;

type gzip_chunk_pull = { readonly is_finished: true } | { readonly is_finished: false; readonly chunk: gzip_byte_chunk };

interface gzip_chunk_source {
  readonly pull_next_chunk: () => Promise<gzip_chunk_pull> | gzip_chunk_pull;
  readonly cancel_source: (cancelReason: unknown) => Promise<void> | void;
}

interface source_failure_tracker {
  failure: Error | undefined;
}

const NO_MORE_CHUNKS: gzip_chunk_pull = { is_finished: true };

function chunk_available(chunk: gzip_byte_chunk): gzip_chunk_pull {
  return { is_finished: false, chunk };
}

function as_chunk_pull(read_result: ReadableStreamReadResult<gzip_byte_chunk>): gzip_chunk_pull {
  return read_result.done ? NO_MORE_CHUNKS : chunk_available(read_result.value);
}

function create_reader_source(
  source_reader: ReadableStreamDefaultReader<gzip_byte_chunk>,
  read_next: () => Promise<ReadableStreamReadResult<gzip_byte_chunk>>,
): gzip_chunk_source {
  return {
    pull_next_chunk: async () => as_chunk_pull(await read_next()),
    cancel_source: (cancel_reason) => source_reader.cancel(cancel_reason),
  };
}

// The same reads, but a failure of the source is remembered so it is not mistaken for damaged gzip data.
function create_tracked_reader_source(
  source_reader: ReadableStreamDefaultReader<gzip_byte_chunk>,
  source_failure_tracker: source_failure_tracker,
): gzip_chunk_source {
  return create_reader_source(source_reader, async () => {
    try {
      return await source_reader.read();
    } catch (sourceReadFailure) {
      source_failure_tracker.failure =
        sourceReadFailure instanceof Error ? sourceReadFailure : new Error('the source stream failed', { cause: sourceReadFailure });
      throw source_failure_tracker.failure;
    }
  });
}

// One place for the pull, enqueue, close and error handling that the encoder and the decoder both need.
function create_stream_from_source(source: gzip_chunk_source, leading_chunks: readonly gzip_byte_chunk[]): ReadableStream<gzip_byte_chunk> {
  return new ReadableStream<gzip_byte_chunk>({
    start(controller) {
      for (const leading_chunk of leading_chunks) {
        controller.enqueue(leading_chunk);
      }
    },
    async pull(controller) {
      try {
        const next_pull = await source.pull_next_chunk();
        if (next_pull.is_finished) {
          controller.close();
          return;
        }
        controller.enqueue(next_pull.chunk);
      } catch (pullFailure) {
        controller.error(pullFailure);
      }
    },
    cancel(cancel_reason) {
      return source.cancel_source(cancel_reason);
    },
  });
}

function create_iterator_source(chunk_iterator: Iterator<gzip_byte_chunk>): gzip_chunk_source {
  return {
    pull_next_chunk: () => {
      const next_chunk = chunk_iterator.next();
      return next_chunk.done === true ? NO_MORE_CHUNKS : chunk_available(next_chunk.value);
    },
    cancel_source: () => {
      chunk_iterator.return?.();
    },
  };
}

// Wraps chunks that are in memory, or produced lazily, as a byte stream (for example a file that was read whole).
export function create_stream_from_chunks(chunks: Iterable<gzip_byte_chunk>): ReadableStream<gzip_byte_chunk> {
  return create_stream_from_source(create_iterator_source(chunks[Symbol.iterator]()), []);
}

function* encode_lines_as_chunks(lines: Iterable<string>): Generator<gzip_byte_chunk, void, undefined> {
  const text_encoder = new TextEncoder();
  for (const line of lines) {
    yield text_encoder.encode(line + LINE_FEED);
  }
}

// Compresses lines (given without line feeds) into a gzip byte stream, one line feed after each line.
// Lines are pulled one at a time. If the line source throws (for example the writer's final count check),
// the stream errors, so the caller must publish its output only after the stream has been read to the end.
export function create_gzip_byte_stream(lines: Iterable<string>): ReadableStream<gzip_byte_chunk> {
  return create_stream_from_chunks(encode_lines_as_chunks(lines)).pipeThrough(new CompressionStream(GZIP_FORMAT_LABEL));
}

/** Passes a byte stream on chunk by chunk and lets the caller watch every read, for example with a time limit. */
export function create_watched_byte_stream(
  source_stream: ReadableStream<gzip_byte_chunk>,
  watch_read: (pending_read: Promise<ReadableStreamReadResult<gzip_byte_chunk>>) => Promise<ReadableStreamReadResult<gzip_byte_chunk>>,
): ReadableStream<gzip_byte_chunk> {
  const source_reader = source_stream.getReader();
  return create_stream_from_source(create_reader_source(source_reader, () => watch_read(source_reader.read())), []);
}

function join_chunks(chunks: readonly gzip_byte_chunk[], total_byte_count: number): gzip_byte_chunk {
  const joined_bytes = new Uint8Array(total_byte_count);
  let write_offset = 0;
  for (const chunk of chunks) {
    joined_bytes.set(chunk, write_offset);
    write_offset += chunk.byteLength;
  }
  return joined_bytes;
}

// The first chunk may hold fewer bytes than the magic number, so chunks are read until there are enough.
async function read_leading_bytes(source_reader: ReadableStreamDefaultReader<gzip_byte_chunk>): Promise<gzip_byte_chunk> {
  const leading_chunks: gzip_byte_chunk[] = [];
  let leading_byte_count = 0;
  while (leading_byte_count < GZIP_MAGIC_BYTES.length) {
    const next_read = await source_reader.read();
    if (next_read.done) {
      break;
    }
    leading_chunks.push(next_read.value);
    leading_byte_count += next_read.value.byteLength;
  }
  return join_chunks(leading_chunks, leading_byte_count);
}

function has_gzip_magic_bytes(leading_bytes: gzip_byte_chunk): boolean {
  return GZIP_MAGIC_BYTES.every((expected_byte, byte_index) => leading_bytes[byte_index] === expected_byte);
}

// Decompresses a gzip byte stream into byte chunks for splitUtf8Lines.
// A file that does not start with the gzip magic bytes (or is empty) is refused with reason notGzip.
// Damaged or cut-short gzip data is refused with reason corruptGzip. A failure of the source stream is rethrown as it is.
export async function* read_gzip_byte_chunks(compressed_stream: ReadableStream<gzip_byte_chunk>): AsyncGenerator<gzip_byte_chunk, void, undefined> {
  const source_reader = compressed_stream.getReader();
  const leading_bytes = await read_leading_bytes(source_reader);
  if (!has_gzip_magic_bytes(leading_bytes)) {
    await source_reader.cancel();
    throw new container_format_error(CONTAINER_FAILURE_REASONS.not_gzip, 'the file is not a gzip file');
  }
  const source_failure_tracker: source_failure_tracker = { failure: undefined };
  const replayed_stream = create_stream_from_source(create_tracked_reader_source(source_reader, source_failure_tracker), [leading_bytes]);
  const decompressed_reader = replayed_stream.pipeThrough(new DecompressionStream(GZIP_FORMAT_LABEL)).getReader();
  let is_decompression_finished = false;
  try {
    for (;;) {
      const next_read = await decompressed_reader.read();
      if (next_read.done) {
        is_decompression_finished = true;
        return;
      }
      yield next_read.value;
    }
  } catch {
    is_decompression_finished = true;
    throw source_failure_tracker.failure ?? new container_format_error(CONTAINER_FAILURE_REASONS.corrupt_gzip, 'the gzip data is damaged or cut short');
  } finally {
    if (!is_decompression_finished) {
      await decompressed_reader.cancel();
    }
  }
}
