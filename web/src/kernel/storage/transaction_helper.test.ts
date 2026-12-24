import 'fake-indexeddb/auto';
import { expect, test, describe } from 'vitest';
import { ready_database, rejection_of } from './storage_test_support';
import { open_versioned_store } from './store_opener';
import { request_result, run_transaction, storage_operation_error, TRANSACTION_MODES, read_stored_value } from './transaction_helper';
import type { migration_step } from './store_opener';
import type { transaction_mode } from './transaction_helper';
import type { database_work } from './transaction_helper';

const NO_VERSION = 0;
const LEDGER_SCHEMA_VERSION = 1;
const LEDGER_DATABASE_PREFIX = 'transaction-helper-test-';
const LEDGER_STORE_NAME = 'ledger';
const ALPHA_KEY = 'alpha';
const BETA_KEY = 'beta';
const ALPHA_VALUE = 'one';
const BETA_VALUE = 'two';
const REPLACED_VALUE = 'replaced';
const WRITTEN_RESULT = 'written';
const WORK_FAILURE_MESSAGE = 'work failed on purpose';
const NOTHING_STORED = 0;
const WORK_FAILURE = new Error(WORK_FAILURE_MESSAGE);

type ledger_work<result> = (transaction: IDBTransaction) => Promise<result>;

interface abort_case {
  readonly title: string;
  readonly failing_work: ledger_work<unknown>;
  readonly expected_cause: unknown;
}

let database_sequence = 0;

const create_ledger_step: migration_step = {
  from_version: NO_VERSION,
  to_version: LEDGER_SCHEMA_VERSION,
  run: (database) => {
    database.createObjectStore(LEDGER_STORE_NAME);
  },
};

async function open_ledger(): Promise<IDBDatabase> {
  database_sequence += 1;
  const database_name = `${LEDGER_DATABASE_PREFIX}${String(database_sequence)}`;
  const steps = [create_ledger_step];
  return ready_database(await open_versioned_store({ factory: indexedDB, database_name, schema_version: LEDGER_SCHEMA_VERSION, steps }));
}

async function with_ledger(body: database_work): Promise<void> {
  const database = await open_ledger();
  try {
    await body(database);
  } finally {
    database.close();
  }
}

function run_ledger<result>(database: IDBDatabase, mode: transaction_mode, work: ledger_work<result>): Promise<result> {
  return run_transaction({ database, store_names: [LEDGER_STORE_NAME], mode, work });
}

function put_ledger(transaction: IDBTransaction, key: string, value: string): Promise<IDBValidKey> {
  return request_result(transaction.objectStore(LEDGER_STORE_NAME).put(value, key));
}

async function expect_ledger_value(database: IDBDatabase, key: string, expected: string): Promise<void> {
  const stored = await run_ledger(database, TRANSACTION_MODES.read, (transaction) => read_stored_value(transaction, LEDGER_STORE_NAME, key));
  expect(stored).toBe(expected);
}

function count_ledger(database: IDBDatabase): Promise<number> {
  const counting: ledger_work<number> = (transaction) => request_result(transaction.objectStore(LEDGER_STORE_NAME).count());
  return run_ledger(database, TRANSACTION_MODES.read, counting);
}

// The returned work first writes alpha, then runs the given step, so a failing step leaves a partial write to roll back.
function after_alpha_write<result>(step: ledger_work<result>): ledger_work<result> {
  return async (transaction) => {
    await put_ledger(transaction, ALPHA_KEY, ALPHA_VALUE);
    return step(transaction);
  };
}

const throw_immediately = (): never => {
  throw WORK_FAILURE;
};

const throwing_work = after_alpha_write(throw_immediately);

const failing_request_work = after_alpha_write((transaction) =>
  request_result(transaction.objectStore(LEDGER_STORE_NAME).add(BETA_VALUE, ALPHA_KEY)),
);

const abort_cases: readonly abort_case[] = [
  { title: 'the work throws before its first await', failing_work: throw_immediately, expected_cause: WORK_FAILURE },
  { title: 'the work throws after a write', failing_work: throwing_work, expected_cause: WORK_FAILURE },
  { title: 'a request inside it fails', failing_work: failing_request_work, expected_cause: expect.anything() },
];

describe('run_transaction', () => {
  test('commits both writes and resolves only after the commit', () =>
    with_ledger(async (database) => {
      const both_writes = after_alpha_write(async (transaction) => {
        await put_ledger(transaction, BETA_KEY, BETA_VALUE);
        return WRITTEN_RESULT;
      });
      expect(await run_ledger(database, TRANSACTION_MODES.write, both_writes)).toBe(WRITTEN_RESULT);
      await expect_ledger_value(database, ALPHA_KEY, ALPHA_VALUE);
      await expect_ledger_value(database, BETA_KEY, BETA_VALUE);
    }));

  test.each(abort_cases)('aborts everything and stores nothing when $title', ({ failing_work, expected_cause }) =>
    with_ledger(async (database) => {
      const failure = await rejection_of(run_ledger(database, TRANSACTION_MODES.write, failing_work));
      expect(failure).toBeInstanceOf(storage_operation_error);
      expect(failure).toMatchObject({ cause: expected_cause });
      expect(await count_ledger(database)).toBe(NOTHING_STORED);
    }),
  );

  test('two reads in one transaction agree while a write to the same store waits', () =>
    with_ledger(async (database) => {
      await run_ledger(database, TRANSACTION_MODES.write, after_alpha_write(() => Promise.resolve()));
      let queued_write: Promise<unknown> = Promise.resolve();
      const reads = await run_ledger(database, TRANSACTION_MODES.read, async (transaction) => {
        const first_read = await read_stored_value(transaction, LEDGER_STORE_NAME, ALPHA_KEY);
        queued_write = run_ledger(database, TRANSACTION_MODES.write, (writing) => put_ledger(writing, ALPHA_KEY, REPLACED_VALUE));
        const second_read = await read_stored_value(transaction, LEDGER_STORE_NAME, ALPHA_KEY);
        return [first_read, second_read];
      });
      await queued_write;
      expect(reads).toEqual([ALPHA_VALUE, ALPHA_VALUE]);
      await expect_ledger_value(database, ALPHA_KEY, REPLACED_VALUE);
    }));
});
