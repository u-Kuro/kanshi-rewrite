import 'fake-indexeddb/auto';
import { test, expect, describe } from 'vitest';
import { open_versioned_store, plan_migration, STORE_OPEN_STATUSES, store_open_error } from './store_opener';
import { ready_database, rejection_of } from './storage_test_support';
import { request_result } from './transaction_helper';
import type { migration_step, store_opening } from './store_opener';

const VERSION_ZERO = 0;
const VERSION_ONE = 1;
const VERSION_TWO = 2;
const VERSION_THREE = 3;
const VERSION_NEWER = 5;
const DATABASE_NAME_PREFIX = 'store-opener-test-';
const ITEMS_STORE_NAME = 'items';
const NOTES_STORE_NAME = 'notes';
const ITEM_KEY = 'first-item';
const ITEM_VALUE = 'kept value';
const FAILURE_MESSAGE = 'second step failed on purpose';

let database_counter = 0;

function next_database_name(): string {
  database_counter += 1;
  return `${DATABASE_NAME_PREFIX}${String(database_counter)}`;
}

const create_items_step: migration_step = {
  from_version: VERSION_ZERO,
  to_version: VERSION_ONE,
  run: (database) => {
    database.createObjectStore(ITEMS_STORE_NAME);
  },
};

const create_notes_step: migration_step = {
  from_version: VERSION_ONE,
  to_version: VERSION_TWO,
  run: (database) => {
    database.createObjectStore(NOTES_STORE_NAME);
  },
};

const failing_notes_step: migration_step = {
  ...create_notes_step,
  run: (database, transaction) => {
    create_notes_step.run(database, transaction);
    throw new Error(FAILURE_MESSAGE);
  },
};

const overshooting_step: migration_step = {
  from_version: VERSION_ZERO,
  to_version: VERSION_THREE,
  run: () => undefined,
};

const jump_to_newer_step: migration_step = { ...create_items_step, to_version: VERSION_NEWER };

const open_store: store_opening = (database_name, schema_version, steps) => {
  return open_versioned_store({ factory: indexedDB, database_name, schema_version, steps });
};

const open_ready: store_opening<IDBDatabase> = (database_name, schema_version, steps) => {
  return open_store(database_name, schema_version, steps).then(ready_database);
};

function write_item(database: IDBDatabase): Promise<IDBValidKey> {
  return request_result(database.transaction(ITEMS_STORE_NAME, 'readwrite').objectStore(ITEMS_STORE_NAME).put(ITEM_VALUE, ITEM_KEY));
}

function read_item(database: IDBDatabase): Promise<unknown> {
  return request_result<unknown>(database.transaction(ITEMS_STORE_NAME, 'readonly').objectStore(ITEMS_STORE_NAME).get(ITEM_KEY));
}

function store_names(database: IDBDatabase): string[] {
  return Array.from(database.objectStoreNames);
}

function expect_plan_refused(steps: readonly migration_step[]): void {
  expect(() => plan_migration(steps, VERSION_ZERO, VERSION_TWO)).toThrow(store_open_error);
}

async function seed_first_release(database_name: string): Promise<void> {
  const first_release = await open_ready(database_name, VERSION_ONE, [create_items_step]);
  await write_item(first_release);
  first_release.close();
}

async function expect_items_only(database: IDBDatabase, expected_version: number): Promise<void> {
  expect(database.version).toBe(expected_version);
  expect(store_names(database)).toEqual([ITEMS_STORE_NAME]);
  expect(await read_item(database)).toBe(ITEM_VALUE);
}

describe('plan_migration', () => {
  test('returns the steps in order whatever order they were given in', () => {
    const plan = plan_migration([create_notes_step, create_items_step], VERSION_ZERO, VERSION_TWO);
    expect(plan).toEqual([create_items_step, create_notes_step]);
  });

  test('returns only the pending steps and nothing when already current', () => {
    expect(plan_migration([create_items_step, create_notes_step], VERSION_ONE, VERSION_TWO)).toEqual([create_notes_step]);
    expect(plan_migration([create_items_step, create_notes_step], VERSION_TWO, VERSION_TWO)).toEqual([]);
  });

  test('throws when a step is missing from the chain', () => {
    expect_plan_refused([create_notes_step]);
  });

  test('throws when a step overshoots the target version', () => {
    expect_plan_refused([overshooting_step]);
  });
});

describe('open_versioned_store', () => {
  test('a fresh open runs both steps inside one open', async () => {
    const database = await open_ready(next_database_name(), VERSION_TWO, [create_items_step, create_notes_step]);
    expect(database.version).toBe(VERSION_TWO);
    expect(store_names(database)).toEqual([ITEMS_STORE_NAME, NOTES_STORE_NAME]);
    database.close();
  });

  test('an upgrade keeps the data that is already stored', async () => {
    const database_name = next_database_name();
    await seed_first_release(database_name);
    const second_release = await open_ready(database_name, VERSION_TWO, [create_items_step, create_notes_step]);
    expect(second_release.version).toBe(VERSION_TWO);
    expect(store_names(second_release)).toEqual([ITEMS_STORE_NAME, NOTES_STORE_NAME]);
    expect(await read_item(second_release)).toBe(ITEM_VALUE);
    second_release.close();
  });

  test('a failing second step leaves the stored version and the stores unchanged', async () => {
    const failing_database_name = next_database_name();
    await seed_first_release(failing_database_name);
    const failure = await rejection_of(open_store(failing_database_name, VERSION_TWO, [create_items_step, failing_notes_step]));
    expect(failure).toBeInstanceOf(store_open_error);
    expect(failure).toMatchObject({ cause: new Error(FAILURE_MESSAGE) });
    const after_failure = await open_ready(failing_database_name, VERSION_ONE, [create_items_step]);
    await expect_items_only(after_failure, VERSION_ONE);
    after_failure.close();
  });

  test('a newer stored version is reported and nothing is written', async () => {
    const database_name = next_database_name();
    const newer_release = await open_ready(database_name, VERSION_NEWER, [jump_to_newer_step]);
    await write_item(newer_release);
    newer_release.close();
    const outcome = await open_store(database_name, VERSION_TWO, [create_items_step, create_notes_step]);
    expect(outcome).toEqual({ status: STORE_OPEN_STATUSES.newer_release, found_version: VERSION_NEWER });
    const untouched = await open_ready(database_name, VERSION_NEWER, [jump_to_newer_step]);
    await expect_items_only(untouched, VERSION_NEWER);
    untouched.close();
  });
});
