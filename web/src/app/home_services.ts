import {
  create_fetch_anilist_pipeline,
  create_timer_time_source,
  create_browser_key_value_storage,
  create_listener_set,
  type listener_set,
  type app_update_decision,
  create_log_channel,
  type log_channel,
  type notice_dispatcher,
} from '../kernel';
import { create_account_browser_page, create_noticed_reauthentication_state, find_account_web_host, watch_refused_tokens } from '../slices/account';
import type { account_control_props } from '../slices/account/ui';
import { create_update_lock_runner } from '../slices/update_runner';
import { create_airing_refreshing } from './airing_refreshing';
import { create_app_update_start } from './app_update_start';
import { create_catalog_startup } from './catalog_startup';
import { create_entry_refreshing } from './entry_refreshing';
import { create_list_saving } from './list_saving';
import { create_recommendation_worker } from './recommendation_worker_factory';
import { create_notice_board, type notice_board } from './notice_board';
import { create_failed_trailer_memory, start_youtube_player } from '../slices/trailers';
import { create_update_runs } from './update_runs';
import type { watching_home_screen_props } from './home_types';

export type account_services = Omit<account_control_props, 'database'>;

export interface app_services extends watching_home_screen_props {
  readonly account: account_services;
  /** Started by the entry point only, so that a test never reaches the network. */
  readonly catalog_startup: ReturnType<typeof create_catalog_startup>;
  /** Also started by the entry point only, for the same reason. */
  readonly check_app_update: () => Promise<app_update_decision | undefined>;
  /** Announced after stored data changed, so that open screens read it again. */
  readonly data_changes: listener_set<[]>;
  readonly updates: ReturnType<typeof create_update_runs>;
  readonly notice_board: notice_board;
  readonly create_recommendation_worker: typeof create_recommendation_worker;
  /** The diagnostics slice installs its sink here. */
  readonly log_channel: log_channel;
}

function create_account_services(page_window: Window, notices: notice_dispatcher): account_services {
  const request_time = create_timer_time_source((finish, duration_milliseconds) => page_window.setTimeout(finish, duration_milliseconds));
  const reauthentication = create_noticed_reauthentication_state(notices);
  return {
    pipeline: watch_refused_tokens(
      create_fetch_anilist_pipeline(request_time, (request_url, request_options) => page_window.fetch(request_url, request_options)),
      reauthentication,
    ),
    client_id: find_account_web_host(page_window.location.href)?.client_id ?? null,
    browser_page: create_account_browser_page(page_window),
    reauthentication,
    now_milliseconds: request_time.read_clock_milliseconds,
  };
}

export function create_home_services(database: IDBDatabase, page_window: Window = window): app_services {
  const notice_board = create_notice_board();
  const log_channel = create_log_channel();
  const account = create_account_services(page_window, notice_board.notices);
  const data_changes = create_listener_set<[]>();
  const local_storage = create_browser_key_value_storage(page_window.localStorage);
  // What the first download and the later update runs share: one lock, one log and one way to say the data changed.
  const run_inputs = {
    database,
    pipeline: account.pipeline,
    run_exclusively: create_update_lock_runner(),
    write_log: log_channel.write_log,
    read_clock_milliseconds: () => Date.now(),
    announce_data_change: data_changes.announce,
  };
  // What every read of the link file needs.
  const manifest_inputs = {
    fetch_file: (file_url: string, request_options?: RequestInit) => page_window.fetch(file_url, request_options),
    manifest_storage: local_storage,
  };
  const catalog_startup = create_catalog_startup({
    ...run_inputs,
    ...manifest_inputs,
    page_address: page_window.location.href,
    notices: notice_board.notices,
  });
  const entry_refreshing = create_entry_refreshing({ database, account, write_log: log_channel.write_log });
  const updates = create_update_runs({ ...run_inputs, create_worker: create_recommendation_worker, history_storage: local_storage });
  return {
    account,
    catalog_startup,
    check_app_update: create_app_update_start({ ...manifest_inputs, notices: notice_board.notices }),
    data_changes,
    watch_data_changes: data_changes.watch,
    refresh_scheduler: entry_refreshing.scheduler,
    refresh_airing_window: create_airing_refreshing({ database, account, write_log: log_channel.write_log }),
    watch_refreshed_entries: entry_refreshing.watch_refreshed_entries,
    updates,
    notice_board,
    log_channel,
    create_recommendation_worker,
    save_list_change: create_list_saving({ database, account, notices: notice_board.notices, write_log: log_channel.write_log }),
    database,
    trailer_services: { failed_trailers: create_failed_trailer_memory(database, Date.now), start_player: start_youtube_player },
    read_now: () => new Date(),
  };
}
