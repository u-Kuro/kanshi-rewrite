import { render } from '@solidjs/web';
import { create_browser_key_value_storage, STORE_OPEN_STATUSES } from '../kernel';
import { apply_cached_color_scheme } from '../slices/settings';
import { AppShell } from './app_shell';
import { ROOT_ELEMENT_ID } from './constants';
import { prepare_app_database } from './database';
import { create_home_services } from './home_services';
import './styles/global.scss';

const root_element = document.getElementById(ROOT_ELEMENT_ID);
if (root_element === null) {
  throw new Error(`Missing root element ${ROOT_ELEMENT_ID}`);
}
const first_paint_storage = create_browser_key_value_storage(window.localStorage);
apply_cached_color_scheme(first_paint_storage, document.documentElement);
const home_services = prepare_app_database({ factory: window.indexedDB, first_paint_storage, root_element: document.documentElement }).then((opened) => {
  if (opened.status !== STORE_OPEN_STATUSES.ready) {
    return null;
  }
  const services = create_home_services(opened.database);
  // The automatic run comes after the first catalog, which it would otherwise build a second time.
  void services.catalog_startup.start().then(services.updates.run_if_due);
  void services.check_app_update();
  return services;
});
render(() => <AppShell home_services={home_services} />, root_element);
