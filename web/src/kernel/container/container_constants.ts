export const LINE_FEED = '\n';
export const UTF8_LABEL = 'utf-8';
export const GZIP_FORMAT_LABEL = 'gzip';
// The first two bytes of every gzip stream (RFC 1952).
export const GZIP_FIRST_MAGIC_BYTE = 0x1f;
export const GZIP_SECOND_MAGIC_BYTE = 0x8b;
export const GZIP_MAGIC_BYTES: readonly number[] = [GZIP_FIRST_MAGIC_BYTE, GZIP_SECOND_MAGIC_BYTE];
