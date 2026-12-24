import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { read_gzip_byte_chunks, split_utf8_lines } from '../../../kernel';

/** The bytes of a file as the web stream that the container functions read. */
export function create_file_byte_stream(file_path: string): ReadableStream<Uint8Array<ArrayBuffer>> {
  return Readable.toWeb(createReadStream(file_path)) as ReadableStream<Uint8Array<ArrayBuffer>>;
}

/** The text lines of a gzip file, read without holding the whole file. */
export function read_gzip_file_lines(file_path: string): AsyncIterable<string> {
  return split_utf8_lines(read_gzip_byte_chunks(create_file_byte_stream(file_path)));
}
