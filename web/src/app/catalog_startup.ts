import { createSignal } from 'solid-js';
import { check_connectivity, create_fetch_connectivity_probe, LOG_LEVEL_WARNING, NOTICE_SEVERITY_WARNING, resolve_label } from '../kernel';
import type { log_function, notice_dispatcher } from '../kernel';
import { read_compiled_version_manifest, type version_manifest_reader_options } from '../slices/app_update';
import { bootstrap_browser_catalog, DEPLOYED_INITIAL_DATA_FILE_NAME, has_readable_catalog } from '../slices/catalog';
import type { browser_catalog_bootstrap_options, catalog_bootstrap_result } from '../slices/catalog';
import type { create_update_lock_runner } from '../slices/update_runner';
import { FIRST_CATALOG_CODE, NO_STATUS_TEXT } from './home_constants';
import { create_message_log } from './message_log';

export interface catalog_startup_inputs
  extends Pick<browser_catalog_bootstrap_options, 'database' | 'pipeline' | 'fetch_file' | 'read_clock_milliseconds'>,
    Pick<version_manifest_reader_options, 'manifest_storage'> {
  /** The page's own address: the deployed copy sits next to it, and an answer from it means the app is online. */
  readonly page_address: string;
  readonly run_exclusively: ReturnType<typeof create_update_lock_runner>;
  readonly notices: notice_dispatcher;
  readonly write_log: log_function;
  readonly announce_data_change: () => void;
}

/** The deployed copy first, then the links of the link file, then a local build (D159). */
async function load_first_catalog(inputs: catalog_startup_inputs, show_status_text: (status_text: string) => void): Promise<catalog_bootstrap_result> {
  const { page_address, fetch_file, manifest_storage } = inputs;
  const manifest = await read_compiled_version_manifest({ fetch_file, manifest_storage });
  const probe = create_fetch_connectivity_probe(fetch_file);
  return bootstrap_browser_catalog({
    ...inputs,
    mirror_sources: {
      compiled_mirrors: [new URL(DEPLOYED_INITIAL_DATA_FILE_NAME, page_address).href],
      learned_mirrors: manifest?.web_initial_data_urls ?? [],
    },
    check_connection: () => check_connectivity({ own_host_probe_url: page_address, fallback_probe_urls: [], probe }),
    show_status_text,
    log_error_messages: create_message_log(inputs.write_log, FIRST_CATALOG_CODE),
  });
}

/** Fetches the catalog on the first start of this browser; later starts find it stored and do nothing. */
export function create_catalog_startup(inputs: catalog_startup_inputs) {
  const [status_text, set_status_text] = createSignal(NO_STATUS_TEXT);

  /** True when this call stored the first catalog. */
  async function store_first_catalog(): Promise<boolean> {
    // Read inside the lock: another tab may have stored it while this one was opening.
    if (await has_readable_catalog(inputs.database)) {
      return false;
    }
    const result = await load_first_catalog(inputs, set_status_text);
    set_status_text(NO_STATUS_TEXT);
    for (const failed_step of 'failed_steps' in result ? result.failed_steps : []) {
      inputs.write_log(LOG_LEVEL_WARNING, FIRST_CATALOG_CODE, `${failed_step.step_source}: ${failed_step.failure_detail}`);
    }
    const has_arrived = 'step_source' in result;
    if (!has_arrived) {
      inputs.notices
        .begin_run()
        .dispatch_notice({ cause: FIRST_CATALOG_CODE, message: resolve_label('catalog_unavailable'), severity: NOTICE_SEVERITY_WARNING });
    }
    return has_arrived;
  }

  /** While another tab holds the update lock, this one leaves the download to it. */
  async function start(): Promise<boolean> {
    const has_arrived = (await inputs.run_exclusively(store_first_catalog)) ?? false;
    if (has_arrived) {
      inputs.announce_data_change();
    }
    return has_arrived;
  }

  return { status_text, start };
}
