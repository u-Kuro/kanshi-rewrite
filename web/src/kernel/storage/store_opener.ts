// The one IndexedDB opener for every web store. It opens the database at the schema version this
// release knows, runs the pending migration steps inside the single versionchange transaction (the
// upgrade completes whole or aborts whole) and refuses to touch a database that a newer release
// has already upgraded.

import { storage_operation_error } from './transaction_helper';

export interface migration_step {
  readonly from_version: number;
  readonly to_version: number;
  // Runs inside the versionchange transaction: IndexedDB work only, no await on anything else.
  readonly run: (database: IDBDatabase, transaction: IDBTransaction) => void;
}

export interface versioned_store_options {
  readonly factory: IDBFactory;
  readonly database_name: string;
  readonly schema_version: number;
  readonly steps: readonly migration_step[];
}

export const STORE_OPEN_STATUSES = {
  ready: 'ready',
  newer_release: 'newer-release',
} as const;

export type opened_store =
  | { readonly status: typeof STORE_OPEN_STATUSES.ready; readonly database: IDBDatabase }
  | { readonly status: typeof STORE_OPEN_STATUSES.newer_release; readonly found_version: number };

const VERSION_ERROR_NAME = 'VersionError';

export class store_open_error extends storage_operation_error {
  override name = 'StoreOpenError';
}

// Returns the steps that take a store from fromVersion to toVersion, in order. A gap in the chain,
// a step that goes backwards or a step that overshoots the target throws.
export function plan_migration(steps: readonly migration_step[], from_version: number, to_version: number): migration_step[] {
  const plan: migration_step[] = [];
  let reached_version = from_version;
  while (reached_version < to_version) {
    const next_step = steps.find((step) => step.from_version === reached_version);
    if (next_step === undefined || next_step.to_version <= reached_version || next_step.to_version > to_version) {
      throw new store_open_error(`No migration step leads from version ${String(reached_version)} towards ${String(to_version)}`);
    }
    plan.push(next_step);
    reached_version = next_step.to_version;
  }
  return plan;
}

// Opening without a version never upgrades an existing database, so this only reads and closes.
function read_stored_version(factory: IDBFactory, database_name: string): Promise<number> {
  return new Promise<number>((resolve_version, reject_version) => {
    const version_request = factory.open(database_name);
    version_request.onsuccess = () => {
      const stored_version = version_request.result.version;
      version_request.result.close();
      resolve_version(stored_version);
    };
    version_request.onerror = () => {
      reject_version(new store_open_error('The stored version could not be read', { cause: version_request.error }));
    };
  });
}

export function open_versioned_store(options: versioned_store_options): Promise<opened_store> {
  const { factory, database_name, schema_version, steps } = options;
  return new Promise<opened_store>((resolve, reject) => {
    const request = factory.open(database_name, schema_version);
    let migration_failure: unknown;
    request.onupgradeneeded = (event) => {
      const transaction = request.transaction;
      if (transaction === null) {
        return;
      }
      try {
        for (const step of plan_migration(steps, event.oldVersion, schema_version)) {
          step.run(request.result, transaction);
        }
      } catch (failure) {
        migration_failure = failure;
        transaction.abort();
      }
    };
    request.onsuccess = () => {
      resolve({ status: STORE_OPEN_STATUSES.ready, database: request.result });
    };
    request.onerror = () => {
      if (request.error?.name === VERSION_ERROR_NAME) {
        // The stored version is higher than schemaVersion: nothing was written, nothing is opened.
        read_stored_version(factory, database_name).then((found_version) => {
          resolve({ status: STORE_OPEN_STATUSES.newer_release, found_version });
        }, reject);
        return;
      }
      reject(new store_open_error('The store could not be opened; an upgrade in progress was rolled back', { cause: migration_failure ?? request.error }));
    };
  });
}

export type store_opening<opened_result = opened_store> = (database_name: string, schema_version: number, steps: readonly migration_step[]) => Promise<opened_result>;
