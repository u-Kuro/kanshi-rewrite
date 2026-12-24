// Helpers for the categories tests that run the store inside a transaction the caller opened. Nothing outside the tests imports this file.
import type { transaction_mode } from '../../../kernel';
import { create_named_store_runner, request_result, run_transaction, TRANSACTION_MODES, DEFAULT_HIDDEN_MEDIA_MODE } from '../../../kernel';
import { expect, it } from 'vitest';
import { CATEGORY_RECORDS_STORE_NAME, FIRST_CATEGORY_POSITION, POSITION_STEP } from '../core/categories_storage_constants';
import type { category_record } from '../core/category_record';
import { read_category_records_in_transaction, replace_category_records_in_transaction } from './categories_store';
import {
  expect_category_names,
  FIRST_MEDIA_ID,
  open_seeded_database,
  SEEDED_CATEGORY_NAMES,
  THIRD_MEDIA_ID,
} from './categories_store_test_support';
import type { hidden_media_lists } from './categories_store_test_support';

const REPLACEMENT_FIRST_NAME = 'Replacement first shelf';
const REPLACEMENT_SECOND_NAME = 'Replacement second shelf';
const CATEGORIES_ABORT_MESSAGE = 'category_abort_after_replace';
const DAMAGED_CATEGORY_KEY = 'damaged_category_key';
const DAMAGED_CATEGORY_TEXT = 'damaged_category_text';
const EMPTY_TEXT = '';
const NEGATIVE_POSITION = -POSITION_STEP;

const replacement_first_category: category_record = {
  category_id: 'replacement_first_id',
  name: REPLACEMENT_FIRST_NAME,
  position: FIRST_CATEGORY_POSITION,
  hidden_media_ids: [THIRD_MEDIA_ID, FIRST_MEDIA_ID, FIRST_MEDIA_ID],
  hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE,
};
const replacement_second_category: category_record = {
  category_id: 'replacement_second_id',
  name: REPLACEMENT_SECOND_NAME,
  position: POSITION_STEP,
  hidden_media_ids: [],
  hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE,
};

const NO_CATEGORY_RECORDS: readonly category_record[] = [];
const NO_CATEGORY_NAMES: readonly string[] = [];
const NO_HIDDEN_MEDIA_LISTS: hidden_media_lists = [];

type categories_follow_up = () => void;

const raw_category_runner = create_named_store_runner(CATEGORY_RECORDS_STORE_NAME);

interface categories_table_row {
  readonly label: string;
}

type seeded_case_body<table_row> = (categories_database: IDBDatabase, current_row: table_row) => Promise<void>;

/** One test per row, each with its own fresh database that holds the three seeded categories. The title may use $label from the row. */
export function seeded_database_cases<table_row extends categories_table_row>(
  title: string,
  table_rows: readonly table_row[],
  body: seeded_case_body<table_row>,
): void {
  it.each(table_rows)(title, async (current_row) => {
    await body(await open_seeded_database(), current_row);
  });
}

/** A raw put that bypasses the category checks, like a damaged database would. */
export function put_raw_category(categories_database: IDBDatabase, raw_category: unknown): Promise<IDBValidKey> {
  return raw_category_runner.write(categories_database, (raw_category_store) =>
    request_result(raw_category_store.put(raw_category, DAMAGED_CATEGORY_KEY)),
  );
}

/** Stored shapes the in-transaction read must refuse. */
export const CORRUPT_STORED_CATEGORIES = [
  { label: 'a category with an empty name', raw_category: { ...replacement_first_category, name: EMPTY_TEXT } },
  { label: 'a category with an extra key', raw_category: { ...replacement_first_category, stray_key: 1 } },
  { label: 'a text instead of a category', raw_category: DAMAGED_CATEGORY_TEXT },
];

function run_categories_transaction<categories_work_output>(
  app_database: IDBDatabase,
  access_mode: transaction_mode,
  categories_work: (categories_transaction: IDBTransaction) => Promise<categories_work_output>,
): Promise<categories_work_output> {
  return run_transaction({ database: app_database, store_names: [CATEGORY_RECORDS_STORE_NAME], mode: access_mode, work: categories_work });
}

/** The stored categories read through the in-transaction primitive, in a read transaction of its own. */
export function read_categories_through_transaction(app_database: IDBDatabase): Promise<category_record[]> {
  return run_categories_transaction(app_database, TRANSACTION_MODES.read, read_category_records_in_transaction);
}

/** Work that fails once the replacement is done, so the transaction around it must abort. */
export function fail_after_categories_replacement(): never {
  throw new Error(CATEGORIES_ABORT_MESSAGE);
}

/** Replaces the stored categories through the in-transaction primitive in a write transaction of its own, then runs the optional follow-up work in that transaction. */
export function replace_categories_through_transaction(
  app_database: IDBDatabase,
  candidate_categories: unknown,
  follow_up_work?: categories_follow_up,
): Promise<void> {
  return run_categories_transaction(app_database, TRANSACTION_MODES.write, async (categories_transaction) => {
    await replace_category_records_in_transaction(categories_transaction, candidate_categories);
    follow_up_work?.();
  });
}

type category_replacement_attempt = (categories_database: IDBDatabase) => Promise<void>;

function attempt_category_replacement_with(replacement_candidates: unknown, follow_up_work?: categories_follow_up): category_replacement_attempt {
  return (categories_database) => replace_categories_through_transaction(categories_database, replacement_candidates, follow_up_work);
}

/** Replacements that must end with the seeded categories unchanged, each as an attempt to run. */
export const REFUSED_CATEGORY_REPLACEMENTS = [
  ...CORRUPT_STORED_CATEGORIES.map((damaged_stored) => ({
    label: damaged_stored.label,
    attempt: attempt_category_replacement_with([replacement_second_category, damaged_stored.raw_category]),
  })),
  {
    label: 'a repeated category id',
    attempt: attempt_category_replacement_with([
      replacement_first_category,
      { ...replacement_second_category, category_id: replacement_first_category.category_id },
    ]),
  },
  { label: 'a negative position', attempt: attempt_category_replacement_with([{ ...replacement_first_category, position: NEGATIVE_POSITION }]) },
  {
    label: 'a hidden media id below the minimum',
    attempt: attempt_category_replacement_with([{ ...replacement_first_category, hidden_media_ids: [0], hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE }]),
  },
  { label: 'a single category instead of a list', attempt: attempt_category_replacement_with(replacement_first_category) },
  {
    label: 'a failure after the categories replacement',
    attempt: attempt_category_replacement_with([replacement_first_category], fail_after_categories_replacement),
  },
] satisfies readonly { label: string; attempt: category_replacement_attempt }[];

/** Replacements that must succeed, with the names and hidden lists expected afterwards. The first one also proves the hidden ids come back sorted and without repeats. */
export const CATEGORY_REPLACEMENT_OUTCOMES = [
  {
    label: 'two categories with an unsorted hidden list',
    replacement: [replacement_first_category, replacement_second_category],
    expected_names: [REPLACEMENT_FIRST_NAME, REPLACEMENT_SECOND_NAME],
    expected_hidden_lists: [[FIRST_MEDIA_ID, THIRD_MEDIA_ID], []],
  },
  { label: 'no categories at all', replacement: NO_CATEGORY_RECORDS, expected_names: NO_CATEGORY_NAMES, expected_hidden_lists: NO_HIDDEN_MEDIA_LISTS },
] satisfies readonly {
  label: string;
  replacement: readonly category_record[];
  expected_names: readonly string[];
  expected_hidden_lists: hidden_media_lists;
}[];

/** Expects the attempted replacement to be refused and the seeded categories to be untouched. */
export async function expect_category_replacement_refused(
  categories_database: IDBDatabase,
  attempt_replacement: category_replacement_attempt,
): Promise<void> {
  await expect(attempt_replacement(categories_database)).rejects.toThrow();
  await expect_category_names(categories_database, SEEDED_CATEGORY_NAMES);
}
