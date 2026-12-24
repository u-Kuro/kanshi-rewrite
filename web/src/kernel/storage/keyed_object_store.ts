const KEY_PATH_OPTION_NAME = 'keyPath';

/** Creates an object store whose records carry their own key in the field (or fields, for a compound key) named by key_path. Call inside a versionchange transaction. */
export function create_keyed_object_store(database: IDBDatabase, store_name: string, key_path: string | string[]): IDBObjectStore {
  return database.createObjectStore(store_name, { [KEY_PATH_OPTION_NAME]: key_path });
}
