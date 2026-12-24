// The one place that turns IndexedDB requests and transactions into promises. One user action is one
// transaction: it commits when its work succeeds and aborts whole when its work throws or a request
// inside it fails.

export const TRANSACTION_MODES = { read: 'readonly', write: 'readwrite' } as const;

export type transaction_mode = (typeof TRANSACTION_MODES)[keyof typeof TRANSACTION_MODES];

export class storage_operation_error extends Error {
  override name = 'StorageOperationError';
}

export interface transaction_run<result> {
  readonly database: IDBDatabase;
  readonly store_names: readonly string[];
  readonly mode: transaction_mode;
  // Await IndexedDB requests only: any other await lets the transaction commit before the work ends.
  readonly work: (transaction: IDBTransaction) => Promise<result>;
}

const STRICT_DURABILITY: IDBTransactionOptions = { durability: 'strict' };
const REQUEST_FAILED_MESSAGE = 'The IndexedDB request failed';
const TRANSACTION_ABORTED_MESSAGE = 'The transaction was aborted and nothing was written';
const TRANSACTION_ENDED_EARLY_MESSAGE = 'The transaction finished before its work did';

export function request_puts(named_store: IDBObjectStore, records: readonly unknown[]): Promise<IDBValidKey>[] {
  return records.map((stored_record) => request_result(named_store.put(stored_record)));
}

export function request_result<output>(request: IDBRequest<output>): Promise<output> {
  return new Promise<output>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(new storage_operation_error(REQUEST_FAILED_MESSAGE, { cause: request.error }));
    };
  });
}

// A promise executor runs at once, so the work starts while the transaction is still active and a
// synchronous throw becomes a rejection.
function start_work<work_result>(run: transaction_run<work_result>, transaction: IDBTransaction): Promise<work_result> {
  return new Promise<work_result>((resolve) => {
    resolve(run.work(transaction));
  });
}

function abort_if_active(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // The transaction already finished or is already aborting, so nothing is left to abort.
  }
}

// Resolves with the work result only after the transaction has committed.
export function run_transaction<result>(run: transaction_run<result>): Promise<result> {
  return new Promise<result>((resolve, reject) => {
    const transaction = run.database.transaction([...run.store_names], run.mode, STRICT_DURABILITY);
    let work_outcome: { readonly result: result } | undefined;
    let work_failure: { readonly reason: unknown } | undefined;
    transaction.oncomplete = () => {
      if (work_outcome === undefined) {
        reject(new storage_operation_error(TRANSACTION_ENDED_EARLY_MESSAGE));
        return;
      }
      resolve(work_outcome.result);
    };
    transaction.onabort = () => {
      const cause = work_failure === undefined ? transaction.error : work_failure.reason;
      reject(new storage_operation_error(TRANSACTION_ABORTED_MESSAGE, { cause }));
    };
    start_work(run, transaction).then(
      (result) => {
        work_outcome = { result };
      },
      (reason: unknown) => {
        work_failure = { reason };
        abort_if_active(transaction);
      },
    );
  });
}

export type database_work = (database: IDBDatabase) => Promise<void>;

/** Reads one stored value by its key; the caller checks its shape. */
export function read_stored_value(transaction: IDBTransaction, store_name: string, key: IDBValidKey): Promise<unknown> {
  return request_result<unknown>(transaction.objectStore(store_name).get(key));
}
