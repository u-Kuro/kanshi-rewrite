/** The record kinds of an initial_data container that the catalog stores (architecture.md section 9). */
export const INITIAL_DATA_RECORD_KINDS = { media_entry: 'media_entry', media_entry_details: 'media_entry_details', catalog_sync_mark: 'catalog_sync_mark' } as const;

/** How many records are read between two storage writes and progress updates. */
export const IMPORT_BATCH_RECORD_COUNT = 1024;

/** A download that brings no answer or no further bytes for this long is given up. */
export const DOWNLOAD_STALL_TIMEOUT_MILLISECONDS = 45_000;

/** The name of the copy that is deployed next to the web app's page. */
export const DEPLOYED_INITIAL_DATA_FILE_NAME = 'initial_data.gzip';
