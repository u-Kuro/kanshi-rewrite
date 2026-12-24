import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, test } from 'vitest';
import { create_browser_key_value_storage, STORE_OPEN_STATUSES } from '../kernel';
import { open_app_database, prepare_app_database } from './database';

test('the app database holds every slice store', async () => {
  const opened = await open_app_database(new IDBFactory());
  const store_names = opened.status === STORE_OPEN_STATUSES.ready ? Array.from(opened.database.objectStoreNames) : [];
  expect(store_names).toMatchInlineSnapshot(`
    [
      "account_records",
      "affinity_ranking",
      "airing_schedule",
      "algorithm_filter",
      "catalog_details",
      "catalog_meta",
      "catalog_records",
      "category_records",
      "custom_dislikes",
      "failed_trailer",
      "recommendation_entry",
      "recommendation_summary",
      "settings_entries",
      "title_items",
      "user_list_entry",
      "user_list_state",
    ]
  `);
});

test('startup refills the first paint cache and applies the stored color scheme', async () => {
  const root_element = document.createElement('div');
  window.localStorage.clear();
  const opened = await prepare_app_database({
    factory: new IDBFactory(),
    first_paint_storage: create_browser_key_value_storage(window.localStorage),
    root_element,
  });
  expect(opened.status).toBe(STORE_OPEN_STATUSES.ready);
  expect(window.localStorage.length).toBe(1);
  expect(root_element.getAttribute('data-color_scheme')).toBe('system');
});
