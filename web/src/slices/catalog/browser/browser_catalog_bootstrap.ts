import type { file_fetch } from '../../../kernel';
import { bootstrap_catalog } from '../core/catalog_bootstrap';
import type { catalog_bootstrap_options, catalog_bootstrap_result } from '../core/catalog_bootstrap';
import { load_initial_data_from_mirror } from './initial_data_mirror';
import { build_catalog_locally, type local_catalog_build_options } from './local_catalog_build';

export interface browser_catalog_bootstrap_options
  extends Omit<catalog_bootstrap_options, 'load_from_mirror' | 'build_locally'>,
    Omit<local_catalog_build_options, 'progress'> {
  readonly fetch_file: file_fetch;
}

/** The first catalog of this browser: the fallback ladder with its real mirror download and local build steps. */
export function bootstrap_browser_catalog(options: browser_catalog_bootstrap_options): Promise<catalog_bootstrap_result> {
  const { database, fetch_file, pipeline, log_error_messages } = options;
  return bootstrap_catalog({
    ...options,
    load_from_mirror: async (mirror_url, progress) => {
      await load_initial_data_from_mirror({ database, mirror_url, fetch_file, progress });
    },
    build_locally: async (progress) => {
      await build_catalog_locally({ database, pipeline, progress, log_error_messages });
    },
  });
}
