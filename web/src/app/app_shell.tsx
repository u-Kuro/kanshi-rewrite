import { createSignal, Show } from 'solid-js';
import { AccountControl } from '../slices/account/ui';
import { UpdateStatusLine } from '../slices/update_runner/ui';
import { APPLICATION_NAME } from './constants';
import { HomeScreen } from './home_screen';
import type { app_services } from './home_services';
import { NoticeArea } from './notice_board';

export interface app_shell_props {
  /** Resolves with what the screens need, or null while this release may not use the database. */
  readonly home_services: Promise<app_services | null>;
}

function AppTitle() {
  return <h1 class="app_shell_title">{APPLICATION_NAME}</h1>;
}

export function AppShell(props: app_shell_props) {
  const [ready_services, set_ready_services] = createSignal<app_services | null>(null);
  void props.home_services.then(set_ready_services);
  return (
    <main class="app_shell">
      <Show when={ready_services()} fallback={<AppTitle />}>
        {(services) => (
          <>
            <AccountControl database={services().database} {...services().account} />
            <AppTitle />
            <NoticeArea board={services().notice_board} />
            <Show when={services().catalog_startup.status_text()}>{(status_text) => <p role="status">{status_text()}</p>}</Show>
            <UpdateStatusLine state={services().updates.state()} on_update_now={() => void services().updates.run_now()} on_cancel={services().updates.cancel} />
            <HomeScreen database={services().database} trailer_services={services().trailer_services} read_now={services().read_now} refresh_airing_window={services().refresh_airing_window} save_list_change={services().save_list_change} watch_data_changes={services().watch_data_changes} refresh_scheduler={services().refresh_scheduler} watch_refreshed_entries={services().watch_refreshed_entries} />
          </>
        )}
      </Show>
    </main>
  );
}
