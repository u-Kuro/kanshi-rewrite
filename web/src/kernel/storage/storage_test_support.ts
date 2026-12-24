// Helpers shared by the storage tests. Nothing outside the tests imports this file.
import { open_versioned_store, STORE_OPEN_STATUSES } from './store_opener';
import type { opened_store } from './store_opener';
import type { key_value_storage } from './versioned_record';

const NOT_READY_MESSAGE = 'The store was expected to open';
const REFUSED_WRITE_MESSAGE = 'The storage refused the write';
const NOT_REJECTED_MESSAGE = 'The promise was expected to reject';

export type database_case = (database: IDBDatabase) => Promise<void>;

export function ready_database(opened: opened_store): IDBDatabase {
  if (opened.status === STORE_OPEN_STATUSES.newer_release) {
    throw new Error(NOT_READY_MESSAGE);
  }
  return opened.database;
}

/** A fresh database of its own that holds what the given step creates. */
export async function open_test_database(create_stores: (database: IDBDatabase) => void): Promise<IDBDatabase> {
  const opened = await open_versioned_store({
    database_name: `test-database-${crypto.randomUUID()}`,
    factory: indexedDB,
    schema_version: 1,
    steps: [{ from_version: 0, to_version: 1, run: create_stores }],
  });
  return ready_database(opened);
}

export function rejection_of(pending: Promise<unknown>): Promise<unknown> {
  return pending.then(
    () => {
      throw new Error(NOT_REJECTED_MESSAGE);
    },
    (failure: unknown) => failure,
  );
}

export function create_memory_key_value_storage(): key_value_storage {
  const stored_texts = new Map<string, string>();
  return {
    read_text: (key) => stored_texts.get(key) ?? null,
    write_text: (key, stored_text) => {
      stored_texts.set(key, stored_text);
    },
  };
}

/** A storage whose writes always fail, like a full or blocked localStorage. */
export function create_refusing_key_value_storage(): key_value_storage {
  return {
    read_text: () => null,
    write_text: () => {
      throw new Error(REFUSED_WRITE_MESSAGE);
    },
  };
}
