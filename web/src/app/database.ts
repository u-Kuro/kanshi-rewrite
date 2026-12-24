import { open_versioned_store, STORE_OPEN_STATUSES } from '../kernel';
import type { key_value_storage, migration_step, opened_store } from '../kernel';
import { create_account_stores } from '../slices/account';
import { create_airing_store } from '../slices/airing';
import { create_algorithm_filter_stores } from '../slices/algorithm_filter';
import { create_catalog_stores } from '../slices/catalog';
import { create_categories_stores } from '../slices/categories';
import { create_custom_dislikes_stores } from '../slices/custom_dislikes';
import { create_recommendation_stores } from '../slices/recommendations';
import { apply_cached_color_scheme, create_settings_stores, restore_first_paint_cache } from '../slices/settings';
import { create_failed_trailer_store } from '../slices/trailers';
import { create_user_list_stores } from '../slices/user_list';
import { APPLICATION_ID } from './constants';

/** Raised by hand together with a new migration step. Nothing is released yet, so version 1 creates everything. */
export const WEB_STORE_SCHEMA_VERSION = 1;

const FIRST_VERSION_STORE_CREATORS: readonly ((database: IDBDatabase) => void)[] = [
  create_account_stores,
  create_airing_store,
  create_algorithm_filter_stores,
  create_catalog_stores,
  create_categories_stores,
  create_custom_dislikes_stores,
  create_recommendation_stores,
  create_settings_stores,
  create_failed_trailer_store,
  create_user_list_stores,
];

export const WEB_MIGRATION_STEPS: readonly migration_step[] = [
  {
    from_version: 0,
    to_version: WEB_STORE_SCHEMA_VERSION,
    run: (database) => {
      for (const create_stores of FIRST_VERSION_STORE_CREATORS) {
        create_stores(database);
      }
    },
  },
];

export function open_app_database(factory: IDBFactory): Promise<opened_store> {
  return open_versioned_store({ factory, database_name: APPLICATION_ID, schema_version: WEB_STORE_SCHEMA_VERSION, steps: WEB_MIGRATION_STEPS });
}

export interface startup_surroundings {
  readonly factory: IDBFactory;
  readonly first_paint_storage: key_value_storage;
  readonly root_element: HTMLElement;
}

/** Opens the database and, when this release may use it, refills the first paint cache from it. */
export async function prepare_app_database(surroundings: startup_surroundings): Promise<opened_store> {
  const opened = await open_app_database(surroundings.factory);
  if (opened.status === STORE_OPEN_STATUSES.ready) {
    await restore_first_paint_cache(opened.database, surroundings.first_paint_storage);
    apply_cached_color_scheme(surroundings.first_paint_storage, surroundings.root_element);
  }
  return opened;
}
