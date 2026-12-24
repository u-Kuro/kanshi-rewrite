import type { file_fetch } from '../../../kernel';
import { create_watched_byte_stream } from '../../../kernel';
import type { stage_progress } from '../../../kernel';
import { DOWNLOAD_STALL_TIMEOUT_MILLISECONDS } from '../core/initial_data_constants';
import { import_initial_data } from './initial_data_import';
import type { initial_data_import_result } from './initial_data_import';

const DOWNLOAD_ERROR_NAME = 'InitialDataDownloadError';
const STALLED = Symbol('stalled');


export interface initial_data_mirror_options {
  readonly database: IDBDatabase;
  /** A base URL of the ladder, without a trailing slash. */
  readonly mirror_url: string;
  readonly fetch_file: file_fetch;
  readonly progress: stage_progress;
}

export class initial_data_download_error extends Error {
  constructor(message: string) {
    super(message);
    this.name = DOWNLOAD_ERROR_NAME;
  }
}

/** Gives back the pending value, or aborts the request and throws when it does not settle within the stall limit. */
async function within_stall_limit<value>(pending_value: Promise<value>, abort_controller: AbortController): Promise<value> {
  let stall_timer: ReturnType<typeof setTimeout> | undefined;
  const stall = new Promise<typeof STALLED>((resolve) => {
    stall_timer = setTimeout(() => {
      resolve(STALLED);
    }, DOWNLOAD_STALL_TIMEOUT_MILLISECONDS);
  });
  try {
    const first_settled = await Promise.race([pending_value, stall]);
    if (first_settled === STALLED) {
      abort_controller.abort();
      throw new initial_data_download_error('the mirror stopped sending');
    }
    return first_settled;
  } finally {
    clearTimeout(stall_timer);
  }
}

/** One mirror rung of the ladder: streams the mirror's initial data into the catalog. A rejection keeps the old catalog. */
export async function load_initial_data_from_mirror(options: initial_data_mirror_options): Promise<initial_data_import_result> {
  const abort_controller = new AbortController();
  try {
    const response = await within_stall_limit(options.fetch_file(options.mirror_url, { signal: abort_controller.signal }), abort_controller);
    if (!response.ok || response.body === null) {
      throw new initial_data_download_error(`the mirror answered ${String(response.status)} without the file`);
    }
    return await import_initial_data({
      database: options.database,
      // The limit runs only while a read waits for the network, not while the importer is busy writing.
      compressed_stream: create_watched_byte_stream(response.body, (pending_read) => within_stall_limit(pending_read, abort_controller)),
      progress: options.progress,
    });
  } catch (load_failure) {
    abort_controller.abort();
    throw load_failure;
  }
}
