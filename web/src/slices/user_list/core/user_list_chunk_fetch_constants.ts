/** Names the request kind, so the pipeline remembers the winning query variant for the rest of the run (architecture 17.2). */
export const USER_LIST_REQUEST_KIND = 'user_list_chunk_request';

export const FIRST_USER_LIST_CHUNK_NUMBER = 1;

/** The chunk count after the first chunk of a media type was read. */
export const FIRST_CHUNK_READ_COUNT = 1;

export const NO_CHUNKS_READ_COUNT = 0;

/** The most entries one chunk request asks for; a larger entries_per_chunk is lowered to it. AniList itself allows 500 (work/docs/anilist/reference/query.md, MediaListCollection perChunk); the HTTP status 500 of the kernel has another meaning and its own constant (D130, D136). */
export const MAXIMUM_ENTRIES_PER_CHUNK = 500;

export const USER_LIST_FETCH_KIND = { complete: 'user_list_complete', failed: 'user_list_failed' } as const;

export const USER_LIST_FAILURE_KIND = { request_failed: 'list_request_failed', chunk_unusable: 'list_chunk_unusable' } as const;

/** The two answers of reading one chunk, before the fetch decides what to do next. */
export const CHUNK_READING_KIND = { readable: 'chunk_reading_readable', failed: 'chunk_reading_failed' } as const;
