// The transaction plumbing every one-store slice repeats, written once: a runner is bound to one object
// store, opens one transaction on that store alone and hands the store to the work.
import type { transaction_mode } from './transaction_helper';
import { run_transaction, TRANSACTION_MODES } from './transaction_helper';

export type named_store_work<work_result> = (named_store: IDBObjectStore) => Promise<work_result>;

export type named_store_mode_run = <work_result>(database: IDBDatabase, work: named_store_work<work_result>) => Promise<work_result>;

type named_store_run = <work_result>(database: IDBDatabase, mode: transaction_mode, work: named_store_work<work_result>) => Promise<work_result>;

export interface named_store_runner {
  readonly run: named_store_run;
  readonly read: named_store_mode_run;
  readonly write: named_store_mode_run;
}

/** The runner of one object store: every run is one transaction on that store alone. */
export function create_named_store_runner(store_name: string): named_store_runner {
  const store_names = [store_name];
  const run: named_store_run = (database, mode, work) =>
    run_transaction({ database, mode, store_names, work: (transaction) => work(transaction.objectStore(store_name)) });
  return {
    run,
    read: (database, work) => run(database, TRANSACTION_MODES.read, work),
    write: (database, work) => run(database, TRANSACTION_MODES.write, work),
  };
}
