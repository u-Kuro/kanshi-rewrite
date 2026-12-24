import { LINE_FEED, UTF8_LABEL } from './container_constants';
import { CONTAINER_FAILURE_REASONS, container_format_error } from './container_errors';

function decode_strictly(decoder: TextDecoder, bytes: Uint8Array | undefined, is_more_coming: boolean): string {
  try {
    return decoder.decode(bytes, { stream: is_more_coming });
  } catch (decodeFailure) {
    if (decodeFailure instanceof TypeError) {
      throw new container_format_error(CONTAINER_FAILURE_REASONS.invalid_encoding, 'the container bytes are not valid UTF-8');
    }
    throw decodeFailure;
  }
}

// Turns byte chunks of any size into text lines. A multi-byte character may be split across chunks.
// A blank line is returned as an empty string; the reader rejects it.
export async function* split_utf8_lines(byte_chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): AsyncGenerator<string, void, undefined> {
  const decoder = new TextDecoder(UTF8_LABEL, { fatal: true });
  let pending_text = '';
  for await (const byte_chunk of byte_chunks) {
    pending_text += decode_strictly(decoder, byte_chunk, true);
    const complete_lines = pending_text.split(LINE_FEED);
    pending_text = complete_lines.pop() ?? '';
    yield* complete_lines;
  }
  pending_text += decode_strictly(decoder, undefined, false);
  if (pending_text.length > 0) {
    yield pending_text;
  }
}
