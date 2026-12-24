import type { media_library } from '../core/media_library';
// The database the media list storage tests start from. Nothing outside the tests imports this file.
import { IDBFactory } from 'fake-indexeddb';
import { open_versioned_store, STORE_OPEN_STATUSES } from '../../../kernel';
import { create_catalog_stores } from '../../catalog';
import { create_recommendation_stores } from '../../recommendations';
import { create_user_list_stores } from '../../user_list';

const NOT_OPENED_MESSAGE = 'The media library database was expected to open';
const DATABASE_NAME = 'media-library-loader-test';
const DATABASE_VERSION = 1;

function create_library_stores(database: IDBDatabase): void {
  create_catalog_stores(database);
  create_recommendation_stores(database);
  create_user_list_stores(database);
}

export async function open_empty_library_database(): Promise<IDBDatabase> {
  const opened = await open_versioned_store({
    factory: new IDBFactory(),
    database_name: DATABASE_NAME,
    schema_version: DATABASE_VERSION,
    steps: [{ from_version: 0, to_version: DATABASE_VERSION, run: create_library_stores }],
  });
  if (opened.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(NOT_OPENED_MESSAGE);
  }
  return opened.database;
}

export const EMPTY_MEDIA_LIBRARY: media_library = { subjects: [], details_by_media_id: new Map(), scores_by_media_id: new Map(), rankings: [] };
