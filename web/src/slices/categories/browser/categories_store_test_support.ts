// Helpers shared by the categories storage tests. Nothing outside the tests imports this file.
import { expect, it } from 'vitest';
import type { migration_step, store_opening } from '../../../kernel';
import { create_named_store_runner, open_versioned_store, request_result, storage_operation_error, STORE_OPEN_STATUSES } from '../../../kernel';
import type { category_record } from '../core/category_record';
import { add_category, create_categories_stores, hide_media_in_category, read_category_list } from './categories_store';
import type { hidden_snapshot } from './categories_store';

const EMPTY_DATABASE_VERSION = 0;
const PREVIOUS_DATABASE_VERSION = 1;
const UPGRADED_DATABASE_VERSION = PREVIOUS_DATABASE_VERSION + 1;
const CATEGORIES_TEST_DATABASE_PREFIX = 'categories_store_test_';
const CATEGORIES_NOT_READY_MESSAGE = 'The categories database was expected to open';
const PREVIOUS_SAMPLE_STORE_NAME = 'previous_sample_store';
const PREVIOUS_SAMPLE_KEY = 'previous_sample_key';
const PREVIOUS_SAMPLE_VALUE = 'previous_sample_value';

export const CATEGORY_IDS = { first: 'category_first', second: 'category_second', third: 'category_third' } as const;
export const CATEGORY_NAMES = { first: 'Alpha shelf', second: 'Bravo shelf', third: 'Charlie shelf' } as const;
export const FIRST_MEDIA_ID = 101;
export const SECOND_MEDIA_ID = 202;
export const THIRD_MEDIA_ID = 303;
export const LATER_MEDIA_ID = 404;
export const ALL_MEDIA_IDS = [FIRST_MEDIA_ID, SECOND_MEDIA_ID, THIRD_MEDIA_ID];

const SEED_CATEGORIES = [
  { category_id: CATEGORY_IDS.first, name: CATEGORY_NAMES.first },
  { category_id: CATEGORY_IDS.second, name: CATEGORY_NAMES.second },
  { category_id: CATEGORY_IDS.third, name: CATEGORY_NAMES.third },
];

export const SEEDED_CATEGORY_NAMES = SEED_CATEGORIES.map((seed_category) => seed_category.name);

const previous_sample_runner = create_named_store_runner(PREVIOUS_SAMPLE_STORE_NAME);

const create_previous_sample_step: migration_step = {
  from_version: EMPTY_DATABASE_VERSION,
  to_version: PREVIOUS_DATABASE_VERSION,
  run: (database) => {
    database.createObjectStore(PREVIOUS_SAMPLE_STORE_NAME);
  },
};

const add_categories_step: migration_step = {
  from_version: PREVIOUS_DATABASE_VERSION,
  to_version: UPGRADED_DATABASE_VERSION,
  run: create_categories_stores,
};

let categories_database_counter = 0;

const open_named_database: store_opening<IDBDatabase> = async (database_name, schema_version, steps) => {
  const opened_categories_store = await open_versioned_store({ database_name, factory: indexedDB, schema_version, steps });
  if (opened_categories_store.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(CATEGORIES_NOT_READY_MESSAGE);
  }
  return opened_categories_store.database;
};

function next_database_name(): string {
  categories_database_counter += 1;
  return `${CATEGORIES_TEST_DATABASE_PREFIX}${String(categories_database_counter)}`;
}

/** A database the app would create today: the one step from empty to the first version adds the categories store. */
export function open_test_categories_database(): Promise<IDBDatabase> {
  const first_step: migration_step = { ...add_categories_step, from_version: EMPTY_DATABASE_VERSION, to_version: PREVIOUS_DATABASE_VERSION };
  return open_named_database(next_database_name(), PREVIOUS_DATABASE_VERSION, [first_step]);
}

export async function open_seeded_database(): Promise<IDBDatabase> {
  const database = await open_test_categories_database();
  for (const seed_category of SEED_CATEGORIES) {
    await add_category({ database, ...seed_category });
  }
  return database;
}

type database_test_body = (database: IDBDatabase) => Promise<void>;

/** One test that starts from a database holding the three seeded categories. */
export function seeded_database_test(test_title: string, body: database_test_body): void {
  it(test_title, async () => {
    await body(await open_seeded_database());
  });
}

/** The stored old version: a database of the previous release that holds one record and no categories store yet. */
export async function open_previous_version_with_sample(database_name: string): Promise<IDBDatabase> {
  const previous_database = await open_named_database(database_name, PREVIOUS_DATABASE_VERSION, [create_previous_sample_step]);
  await previous_sample_runner.write(previous_database, (sample_store) =>
    request_result(sample_store.put(PREVIOUS_SAMPLE_VALUE, PREVIOUS_SAMPLE_KEY)),
  );
  return previous_database;
}

export function open_upgraded_version(database_name: string): Promise<IDBDatabase> {
  return open_named_database(database_name, UPGRADED_DATABASE_VERSION, [create_previous_sample_step, add_categories_step]);
}

export function sample_database_name(): string {
  return next_database_name();
}

export async function expect_previous_sample_kept(database: IDBDatabase): Promise<void> {
  const stored_sample: unknown = await previous_sample_runner.read(database, (sample_store) =>
    request_result(sample_store.get(PREVIOUS_SAMPLE_KEY)),
  );
  expect(stored_sample).toBe(PREVIOUS_SAMPLE_VALUE);
}

async function read_listed_categories<listed_value>(
  database: IDBDatabase,
  pick: (listed_record: category_record) => listed_value,
): Promise<listed_value[]> {
  const category_list = await read_category_list(database);
  return category_list.map(pick);
}

export async function expect_category_names(database: IDBDatabase, expected_names: readonly string[]): Promise<void> {
  expect(await read_listed_categories(database, (listed_record) => listed_record.name)).toEqual(expected_names);
}

export async function expect_positions_follow_list_order(database: IDBDatabase): Promise<void> {
  const positions = await read_listed_categories(database, (listed_record) => listed_record.position);
  expect(positions).toEqual([...positions.keys()]);
}

export async function expect_hidden_media_ids(database: IDBDatabase, category_id: string, expected_ids: readonly number[]): Promise<void> {
  const category_list = await read_category_list(database);
  const listed_category = category_list.find((listed_record) => listed_record.category_id === category_id);
  expect(listed_category?.hidden_media_ids ?? []).toEqual(expected_ids);
}

/** The hidden list of every category, in list order. */
export type hidden_media_lists = readonly (readonly number[])[];

export async function expect_hidden_media_lists(database: IDBDatabase, expected_lists: hidden_media_lists): Promise<void> {
  const hidden_lists = await read_listed_categories(database, (listed_record) => listed_record.hidden_media_ids);
  expect(hidden_lists).toEqual(expected_lists);
}

export function expect_snapshot_category_ids(snapshot: hidden_snapshot, expected_ids: readonly string[]): void {
  expect(snapshot.map((entry) => entry.category_id)).toEqual(expected_ids);
}

export async function hide_media_ids(database: IDBDatabase, category_id: string, media_ids: readonly number[]): Promise<void> {
  for (const media_id of media_ids) {
    await hide_media_in_category(database, category_id, media_id);
  }
}

/** The state the unhide tests start from: the first category hides all three media, the second hides only the second one. */
async function hide_sample_media(database: IDBDatabase): Promise<void> {
  await hide_media_ids(database, CATEGORY_IDS.first, ALL_MEDIA_IDS);
  await hide_media_ids(database, CATEGORY_IDS.second, [SECOND_MEDIA_ID]);
}

/** One test that starts from the seeded database after the sample media were hidden. */
export function hidden_sample_database_test(test_title: string, body: database_test_body): void {
  seeded_database_test(test_title, async (database) => {
    await hide_sample_media(database);
    await body(database);
  });
}

export async function expect_write_refused(pending_write: Promise<unknown>): Promise<void> {
  await expect(pending_write).rejects.toBeInstanceOf(storage_operation_error);
}
