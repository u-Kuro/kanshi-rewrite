import { create_browser_key_value_storage } from '../kernel';
import type { file_fetch } from '../kernel';
import { create_catalog_startup } from './catalog_startup';
import { create_home_services } from './home_services';

export const TEST_PAGE_ADDRESS = 'https://web.example/app/';

/** A local build would mean a real request; it fails at once instead. */
const unused_pipeline = { send_request: () => Promise.reject(new Error('no local build in this test')) };

/** A startup over one test database that records what it asks the network for. */
export function create_test_startup(database: IDBDatabase, fetch_file: file_fetch) {
  const services = create_home_services(database);
  const requested_urls: string[] = [];
  const startup = create_catalog_startup({
    database,
    pipeline: unused_pipeline,
    fetch_file: (file_url, request_options) => {
      requested_urls.push(file_url);
      return fetch_file(file_url, request_options);
    },
    manifest_storage: create_browser_key_value_storage(window.localStorage),
    page_address: TEST_PAGE_ADDRESS,
    run_exclusively: (work) => work(),
    notices: services.notice_board.notices,
    write_log: services.log_channel.write_log,
    announce_data_change: services.data_changes.announce,
    read_clock_milliseconds: () => 0,
  });
  return { services, startup, requested_urls };
}
