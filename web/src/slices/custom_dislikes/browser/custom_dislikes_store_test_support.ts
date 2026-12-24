// Helpers shared by the custom dislikes storage tests. Nothing outside the tests imports this file.
import { expect, it } from 'vitest';
import {
  open_versioned_store,
  run_transaction,
  TRANSACTION_MODES,
  SWITCH_STATE_YES,
  STORE_OPEN_STATUSES,
  SET_ACTION_EXCLUDE,
  FILTER_CHOICE_ANY,
  CONDITION_KIND_TEXT,
  CONDITION_KIND_SWITCH,
  CONDITION_KIND_SET,
  CONDITION_KIND_NUMBER,
} from '../../../kernel';
import type { filter_condition, migration_step, transaction_mode } from '../../../kernel';
import { CUSTOM_DISLIKE_FIELDS } from '../core/custom_dislike_fields';
import type { custom_dislike_record } from '../core/custom_dislike_record';
import { CUSTOM_DISLIKE_STRENGTH } from '../core/custom_dislike_strengths';
import { CUSTOM_DISLIKES_STORE_NAME } from '../core/custom_dislikes_storage_constants';
import {
  create_custom_dislikes_stores,
  read_custom_dislike_records_in_transaction,
  read_custom_dislikes,
  replace_custom_dislike_records_in_transaction,
  run_custom_dislikes_request,
  save_custom_dislike,
} from './custom_dislikes_store';
import type { database_case } from '../../../kernel/storage/storage_test_support';

const DISLIKES_EMPTY_DATABASE_VERSION = 0;
const DISLIKES_TEST_DATABASE_VERSION = 1;
const DISLIKES_TEST_DATABASE_PREFIX = 'custom-dislikes-store-test-';
const DISLIKES_NOT_READY_MESSAGE = 'The custom dislikes database was expected to open';
const SAMPLE_GENRE = 'dislike_sample_genre';
const REPLACING_GENRE = 'dislike_replacing_genre';
const SAMPLE_NEEDLE = 'dislike_sample_needle';
const STRAY_KEY_VALUE = 1;
const DISLIKES_ABORT_MESSAGE = 'dislike_abort_after_replace';

export const UNKNOWN_FIELD_NAME = 'dislike_unknown_field';
export const NO_RECORDS: readonly custom_dislike_record[] = [];

const create_dislikes_stores_step: migration_step = {
  from_version: DISLIKES_EMPTY_DATABASE_VERSION,
  to_version: DISLIKES_TEST_DATABASE_VERSION,
  run: create_custom_dislikes_stores,
};

let dislikes_database_counter = 0;

export async function open_test_dislikes_database(): Promise<IDBDatabase> {
  dislikes_database_counter += 1;
  const opened_dislikes_store = await open_versioned_store({
    database_name: `${DISLIKES_TEST_DATABASE_PREFIX}${String(dislikes_database_counter)}`,
    factory: indexedDB,
    schema_version: DISLIKES_TEST_DATABASE_VERSION,
    steps: [create_dislikes_stores_step],
  });
  if (opened_dislikes_store.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(DISLIKES_NOT_READY_MESSAGE);
  }
  return opened_dislikes_store.database;
}

/** A test that gets its own fresh database. */
export function database_test(title: string, body: database_case): void {
  it(title, async () => {
    await body(await open_test_dislikes_database());
  });
}

/** One test per case, each with its own fresh database. The title may use $label from the case. */
export function database_cases<case_shape extends { readonly label: string }>(
  title: string,
  cases: readonly case_shape[],
  body: (database: IDBDatabase, current_case: case_shape) => Promise<void>,
): void {
  it.each(cases)(title, async (current_case) => {
    await body(await open_test_dislikes_database(), current_case);
  });
}

const sample_set_condition: filter_condition = {
  condition_kind: CONDITION_KIND_SET,
  action: SET_ACTION_EXCLUDE,
  mode: FILTER_CHOICE_ANY,
  values: [SAMPLE_GENRE],
};
const replacing_set_condition: filter_condition = { ...sample_set_condition, values: [REPLACING_GENRE] };
const sample_switch_condition: filter_condition = { condition_kind: CONDITION_KIND_SWITCH, state: SWITCH_STATE_YES };
const UNKNOWN_STRENGTH = 'unbearable';

const sample_number_condition: filter_condition = { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: true };
const sample_text_condition: filter_condition = { condition_kind: CONDITION_KIND_TEXT, needle: SAMPLE_NEEDLE };

export const genres_record: custom_dislike_record = { field_name: CUSTOM_DISLIKE_FIELDS.genres, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_set_condition };
export const replaced_genres_record: custom_dislike_record = { ...genres_record, condition: replacing_set_condition };
// jscpd:ignore-start - different meaning: this is the valid licensed fixture, the rejected row below it is the wrong condition kind on purpose
export const licensed_record: custom_dislike_record = { field_name: CUSTOM_DISLIKE_FIELDS.licensed, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_switch_condition };
// jscpd:ignore-end
export const weighted_score_record: custom_dislike_record = { field_name: CUSTOM_DISLIKE_FIELDS.weighted_score, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_number_condition };

// jscpd:ignore-start - different meaning: this is the mild variant of the weighted score fixture, not a copy of a neighbour
export const mild_weighted_score_record: custom_dislike_record = { ...weighted_score_record, strength: CUSTOM_DISLIKE_STRENGTH.mild };
// jscpd:ignore-end

const set_on_number_field_record: custom_dislike_record = { field_name: CUSTOM_DISLIKE_FIELDS.episodes, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_set_condition };

/** Records the schema must refuse, each valid in shape but not for its field. */
export const REJECTED_SAVES = [
  { label: 'a set condition on a number field', record: set_on_number_field_record },
  { label: 'a text condition on a set field', record: { field_name: CUSTOM_DISLIKE_FIELDS.tags, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_text_condition } },
  { label: 'a number condition on the switch field', record: { field_name: CUSTOM_DISLIKE_FIELDS.licensed, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_number_condition } },
] satisfies readonly { label: string; record: custom_dislike_record }[];

/** Stored shapes the read must refuse. The raw put bypasses the save check, like a damaged database would. */
export const CORRUPT_STORED_RECORDS = [
  { label: 'a field that is not offered', raw_record: { field_name: UNKNOWN_FIELD_NAME, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: sample_set_condition } },
  { label: 'a condition of the wrong kind', raw_record: set_on_number_field_record },
  { label: 'a record with an extra key', raw_record: { ...licensed_record, stray_key: STRAY_KEY_VALUE } },
  { label: 'a record without a strength', raw_record: { field_name: CUSTOM_DISLIKE_FIELDS.genres, condition: sample_set_condition } },
  { label: 'a strength that is not offered', raw_record: { ...genres_record, strength: UNKNOWN_STRENGTH } },
];

export function put_raw_custom_dislike(database: IDBDatabase, raw_record: unknown): Promise<IDBValidKey> {
  return run_custom_dislikes_request(database, (dislikes_store) => dislikes_store.put(raw_record), TRANSACTION_MODES.write);
}

export async function expect_stored_records(database: IDBDatabase, expected_records: readonly custom_dislike_record[]): Promise<void> {
  expect(await read_custom_dislikes(database)).toEqual(expected_records);
}

function run_dislikes_transaction<dislikes_work_output>(
  database: IDBDatabase,
  access_mode: transaction_mode,
  dislikes_work: (dislikes_transaction: IDBTransaction) => Promise<dislikes_work_output>,
): Promise<dislikes_work_output> {
  return run_transaction({ database, store_names: [CUSTOM_DISLIKES_STORE_NAME], mode: access_mode, work: dislikes_work });
}

/** The stored records read through the in-transaction primitive, in a read transaction of its own. */
export function read_dislikes_through_transaction(database: IDBDatabase): Promise<custom_dislike_record[]> {
  return run_dislikes_transaction(database, TRANSACTION_MODES.read, read_custom_dislike_records_in_transaction);
}

/** Work that fails once the replacement is done, so the transaction around it must abort. */
export function fail_after_dislikes_replacement(): never {
  throw new Error(DISLIKES_ABORT_MESSAGE);
}

/** Replaces the stored records through the in-transaction primitive in a write transaction of its own, then runs the optional follow-up work in that transaction. */
export function replace_dislikes_through_transaction(database: IDBDatabase, candidate_records: unknown, follow_up_work?: () => void): Promise<void> {
  return run_dislikes_transaction(database, TRANSACTION_MODES.write, async (dislikes_transaction) => {
    await replace_custom_dislike_records_in_transaction(dislikes_transaction, candidate_records);
    follow_up_work?.();
  });
}

type dislike_replacement_attempt = database_case;

function attempt_dislikes_replacement_with(replacement_candidates: unknown, follow_up_work?: () => void): dislike_replacement_attempt {
  return (database) => replace_dislikes_through_transaction(database, replacement_candidates, follow_up_work);
}

/** Replacements that must end with the stored records unchanged, each as an attempt to run. */
export const REFUSED_DISLIKE_REPLACEMENTS = [
  ...CORRUPT_STORED_RECORDS.map((corrupt_stored) => ({
    label: corrupt_stored.label,
    attempt: attempt_dislikes_replacement_with([licensed_record, corrupt_stored.raw_record]),
  })),
  { label: 'a single record instead of a list', attempt: attempt_dislikes_replacement_with(weighted_score_record) },
  { label: 'a failure after the dislikes replacement', attempt: attempt_dislikes_replacement_with([licensed_record], fail_after_dislikes_replacement) },
] satisfies readonly { label: string; attempt: dislike_replacement_attempt }[];

/** Replacements that must succeed, with the records expected afterwards. */
export const DISLIKE_REPLACEMENT_OUTCOMES = [
  { label: 'two records', replacement: [weighted_score_record, replaced_genres_record], expected: [replaced_genres_record, weighted_score_record] },
  { label: 'an empty list', replacement: NO_RECORDS, expected: NO_RECORDS },
] satisfies readonly { label: string; replacement: readonly custom_dislike_record[]; expected: readonly custom_dislike_record[] }[];

/** Seeds one record, expects the attempted replacement to be refused, and expects the seeded record to be untouched. */
export async function expect_dislike_replacement_refused(database: IDBDatabase, attempt_replacement: dislike_replacement_attempt): Promise<void> {
  await save_custom_dislike(database, replaced_genres_record);
  await expect(attempt_replacement(database)).rejects.toThrow();
  await expect_stored_records(database, [replaced_genres_record]);
}
