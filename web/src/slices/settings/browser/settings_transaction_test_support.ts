// Helpers for the settings tests that run the store inside a transaction the caller opened. Nothing outside the tests imports this file.
import { expect, it } from 'vitest';
import type { transaction_mode } from '../../../kernel';
import { run_transaction, TRANSACTION_MODES } from '../../../kernel';
import { COLOR_SCHEME_ENTRY, COLOR_SCHEME_VALUES } from '../core/color_scheme_entry';
import type { color_scheme } from '../core/color_scheme_entry';
import { SETTINGS_ENTRIES_STORE_NAME } from '../core/settings_storage_constants';
import type { settings_stored_entry } from '../core/settings_stored_entry';
import { read_settings_entries_in_transaction, replace_settings_entries_in_transaction } from './settings_store';
import { open_settings_fixture, read_color_scheme, read_stored_entry_names, save_test_color_scheme } from './settings_store_test_support';
import type { settings_fixture } from './settings_store_test_support';

const UNKNOWN_ENTRY_NAME = 'settings_unknown_entry';
const INVALID_COLOR_SCHEME = 'settings_invalid_scheme';
const SETTINGS_ABORT_MESSAGE = 'settings_abort_after_replace';

const dark_entry: settings_stored_entry = { entry_name: COLOR_SCHEME_ENTRY.entry_name, value: COLOR_SCHEME_VALUES.dark };
const light_entry: settings_stored_entry = { ...dark_entry, value: COLOR_SCHEME_VALUES.light };

export const NO_SETTINGS_ENTRIES: readonly settings_stored_entry[] = [];
const NO_ENTRY_NAMES: readonly IDBValidKey[] = [];
const OWNED_ENTRY_NAMES: readonly IDBValidKey[] = [COLOR_SCHEME_ENTRY.entry_name];
const UNKNOWN_ENTRY_LABEL = 'an unknown entry name';
export const SAVED_DARK_ENTRIES: readonly settings_stored_entry[] = [dark_entry];

type settings_follow_up = () => void;

interface settings_table_row {
  readonly label: string;
}

type settings_case_body<settings_row> = (fixture: settings_fixture, current_settings_row: settings_row) => Promise<void>;

/** One test per row, each with its own fresh database and first paint storage. The title may use $label from the row. */
export function settings_fixture_cases<settings_row extends settings_table_row>(
  test_title: string,
  settings_rows: readonly settings_row[],
  body: settings_case_body<settings_row>,
): void {
  it.each(settings_rows)(test_title, async (current_settings_row) => {
    await body(await open_settings_fixture(), current_settings_row);
  });
}

/** Stored settings the in-transaction read must leave out, as the raw put of a name and a value. */
export const IGNORED_STORED_SETTINGS = [
  { label: UNKNOWN_ENTRY_LABEL, raw_entry_name: UNKNOWN_ENTRY_NAME, raw_value: COLOR_SCHEME_VALUES.dark },
  { label: 'a value no color scheme has', raw_entry_name: COLOR_SCHEME_ENTRY.entry_name, raw_value: INVALID_COLOR_SCHEME },
];

function run_settings_work<settings_work_output>(
  app_database: IDBDatabase,
  access_mode: transaction_mode,
  settings_work: (settings_transaction: IDBTransaction) => Promise<settings_work_output>,
): Promise<settings_work_output> {
  return run_transaction({ database: app_database, store_names: [SETTINGS_ENTRIES_STORE_NAME], mode: access_mode, work: settings_work });
}

/** The stored entries read through the in-transaction primitive, in a read transaction of its own. */
export function read_settings_through_transaction(app_database: IDBDatabase): Promise<settings_stored_entry[]> {
  return run_settings_work(app_database, TRANSACTION_MODES.read, read_settings_entries_in_transaction);
}

/** Work that fails once the replacement is done, so the transaction around it must abort. */
export function fail_after_settings_replacement(): never {
  throw new Error(SETTINGS_ABORT_MESSAGE);
}

/** Replaces the stored entries through the in-transaction primitive in a write transaction of its own, then runs the optional follow-up work in that transaction. */
export function replace_settings_through_transaction(
  app_database: IDBDatabase,
  candidate_settings: unknown,
  follow_up_work?: settings_follow_up,
): Promise<void> {
  return run_settings_work(app_database, TRANSACTION_MODES.write, async (settings_transaction) => {
    await replace_settings_entries_in_transaction(settings_transaction, candidate_settings);
    follow_up_work?.();
  });
}

type settings_replacement_attempt = (settings_database: IDBDatabase) => Promise<void>;

function attempt_settings_replacement_with(replacement_candidates: unknown, follow_up_work?: settings_follow_up): settings_replacement_attempt {
  return (settings_database) => replace_settings_through_transaction(settings_database, replacement_candidates, follow_up_work);
}

/** Replacements that must end with the saved light scheme unchanged, each as an attempt to run. */
export const REFUSED_SETTINGS_REPLACEMENTS = [
  { label: UNKNOWN_ENTRY_LABEL, attempt: attempt_settings_replacement_with([{ ...dark_entry, entry_name: UNKNOWN_ENTRY_NAME }]) },
  { label: 'a value the entry refuses', attempt: attempt_settings_replacement_with([{ ...dark_entry, value: INVALID_COLOR_SCHEME }]) },
  { label: 'a repeated entry name', attempt: attempt_settings_replacement_with([dark_entry, light_entry]) },
  { label: 'an entry with an extra key', attempt: attempt_settings_replacement_with([{ ...dark_entry, stray_key: 1 }]) },
  { label: 'a single entry instead of a list', attempt: attempt_settings_replacement_with(dark_entry) },
  { label: 'a failure after the settings replacement', attempt: attempt_settings_replacement_with([dark_entry], fail_after_settings_replacement) },
] satisfies readonly { label: string; attempt: settings_replacement_attempt }[];

/** Replacements that must succeed, with the color scheme and the stored names expected afterwards. */
export const SETTINGS_REPLACEMENT_OUTCOMES = [
  { label: 'the color scheme', replacement: [dark_entry], expected_scheme: COLOR_SCHEME_VALUES.dark, expected_names: OWNED_ENTRY_NAMES },
  { label: 'no settings at all', replacement: NO_SETTINGS_ENTRIES, expected_scheme: COLOR_SCHEME_ENTRY.default_value, expected_names: NO_ENTRY_NAMES },
] satisfies readonly {
  label: string;
  replacement: readonly settings_stored_entry[];
  expected_scheme: color_scheme;
  expected_names: readonly IDBValidKey[];
}[];

/** Saves the light scheme, expects the attempted replacement to be refused, and expects the saved scheme and the stored names to be untouched. */
export async function expect_settings_replacement_refused(fixture: settings_fixture, attempt_replacement: settings_replacement_attempt): Promise<void> {
  await save_test_color_scheme(fixture, COLOR_SCHEME_VALUES.light);
  await expect(attempt_replacement(fixture.database)).rejects.toThrow();
  await expect_settings_state(fixture, COLOR_SCHEME_VALUES.light, OWNED_ENTRY_NAMES);
}

/** The color scheme read back and the names stored: the two things a replacement may change. */
export async function expect_settings_state(
  fixture: settings_fixture,
  expected_scheme: color_scheme,
  expected_names: readonly IDBValidKey[],
): Promise<void> {
  expect(await read_color_scheme(fixture)).toBe(expected_scheme);
  expect(await read_stored_entry_names(fixture.database)).toEqual(expected_names);
}

/** The entries the in-transaction read returns for the fixture database. */
export async function expect_settings_read(fixture: settings_fixture, expected_entries: readonly settings_stored_entry[]): Promise<void> {
  expect(await read_settings_through_transaction(fixture.database)).toEqual(expected_entries);
}
