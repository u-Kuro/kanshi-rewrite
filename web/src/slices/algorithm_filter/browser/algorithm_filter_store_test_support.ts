// Helpers shared by the algorithm filter storage tests. Nothing outside the tests imports this file.
import { expect, it } from 'vitest';
import { create_named_store_runner, open_versioned_store, request_result, run_transaction, STORE_OPEN_STATUSES, TRANSACTION_MODES } from '../../../kernel';
import { ALGORITHM_FEATURES } from '../core/algorithm_features';
import type { algorithm_feature_name } from '../core/algorithm_features';
import { filter_record_of } from '../core/algorithm_filter_record';
import type { algorithm_filter_record } from '../core/algorithm_filter_record';
import { ALGORITHM_FILTER_STORE_NAME } from '../core/algorithm_filter_storage_constants';
import {
  create_algorithm_filter_stores,
  read_algorithm_filter_records,
  read_algorithm_filter_records_in_transaction,
  read_excluded_algorithm_features,
  replace_algorithm_filter_records_in_transaction,
  set_algorithm_features_excluded,
  set_algorithm_value_choice,
} from './algorithm_filter_store';
import type { value_choice } from '../core/algorithm_filter_record';
import type { transaction_mode } from '../../../kernel';

const FILTER_EMPTY_DATABASE_VERSION = 0;
const FILTER_TEST_DATABASE_VERSION = 1;
const FILTER_TEST_DATABASE_PREFIX = 'algorithm-filter-store-test-';
const FILTER_NOT_READY_MESSAGE = 'The algorithm filter database was expected to open';
const STRAY_FILTER_VALUE = 1;
const FILTER_ABORT_MESSAGE = 'filter_abort_after_replace';

export const FEATURES_EXCLUDED = true;
export const FEATURES_INCLUDED = false;
export const UNKNOWN_FEATURE_NAME = 'filter_unknown_feature';
export const NO_EXCLUDED_FEATURES: readonly algorithm_feature_name[] = [];
export const GENRES_ONLY = [ALGORITHM_FEATURES.genres] as const;
export const TAGS_ONLY = [ALGORITHM_FEATURES.tags] as const;
export const NEVER_EXCLUDED_ONLY = [ALGORITHM_FEATURES.weighted_score] as const;
export const DOUBLED_GENRES = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.genres] as const;
export const GENRES_AND_TAGS = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags] as const;
export const UNSORTED_EXCLUDED_FEATURES = [ALGORITHM_FEATURES.relations_count, ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.weighted_score] as const;
export const SORTED_EXCLUDED_FEATURES = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.relations_count, ALGORITHM_FEATURES.weighted_score] as const;
export const SORTED_LENGTH_FEATURES = [
  ALGORITHM_FEATURES.chapters,
  ALGORITHM_FEATURES.duration,
  ALGORITHM_FEATURES.episodes,
  ALGORITHM_FEATURES.volumes,
] as const;

const raw_filter_store_runner = create_named_store_runner(ALGORITHM_FILTER_STORE_NAME);

let filter_database_counter = 0;

export async function open_test_filter_database(): Promise<IDBDatabase> {
  filter_database_counter += 1;
  const opened_filter_store = await open_versioned_store({
    database_name: `${FILTER_TEST_DATABASE_PREFIX}${String(filter_database_counter)}`,
    factory: indexedDB,
    schema_version: FILTER_TEST_DATABASE_VERSION,
    steps: [{ from_version: FILTER_EMPTY_DATABASE_VERSION, to_version: FILTER_TEST_DATABASE_VERSION, run: create_algorithm_filter_stores }],
  });
  if (opened_filter_store.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(FILTER_NOT_READY_MESSAGE);
  }
  return opened_filter_store.database;
}

/** A test that gets its own fresh database. */
export function filter_database_test(test_title: string, test_body: (filter_database: IDBDatabase) => Promise<unknown>): void {
  it(test_title, async () => {
    await test_body(await open_test_filter_database());
  });
}

/** One test per case, each with its own fresh database. The title may use $label from the case. */
export function filter_database_cases<filter_case_shape extends { readonly label: string }>(
  cases_title: string,
  filter_cases: readonly filter_case_shape[],
  case_body: (filter_database: IDBDatabase, filter_case: filter_case_shape) => Promise<unknown>,
): void {
  it.each(filter_cases)(cases_title, async (filter_case) => {
    await case_body(await open_test_filter_database(), filter_case);
  });
}

/** Calls the store must refuse as a whole, each with a name list that holds a name the model does not know. */
export const REFUSED_CHANGES = [
  { label: 'excluding an unknown feature', feature_names: [UNKNOWN_FEATURE_NAME], is_excluded: FEATURES_EXCLUDED },
  {
    label: 'excluding a known feature next to an unknown one',
    feature_names: [ALGORITHM_FEATURES.weighted_score, UNKNOWN_FEATURE_NAME],
    is_excluded: FEATURES_EXCLUDED,
  },
  { label: 'including an unknown feature', feature_names: [UNKNOWN_FEATURE_NAME], is_excluded: FEATURES_INCLUDED },
  {
    label: 'including a known feature next to an unknown one',
    feature_names: [ALGORITHM_FEATURES.genres, UNKNOWN_FEATURE_NAME],
    is_excluded: FEATURES_INCLUDED,
  },
] satisfies readonly { label: string; feature_names: readonly string[]; is_excluded: boolean }[];

/** Stored shapes the read must refuse. The raw put bypasses the name check, like a damaged database would. */
export const CORRUPT_FILTER_RECORDS = [
  { label: 'a feature that is not offered', raw_record: { feature_name: UNKNOWN_FEATURE_NAME } },
  { label: 'a record that carries a stray key', raw_record: { feature_name: ALGORITHM_FEATURES.tags, stray_key: STRAY_FILTER_VALUE } },
];

export function put_raw_filter_record(filter_database: IDBDatabase, damaged_record: unknown): Promise<IDBValidKey> {
  return raw_filter_store_runner.run(filter_database, TRANSACTION_MODES.write, (filter_store) => request_result(filter_store.put(damaged_record)));
}

export async function expect_excluded_features(filter_database: IDBDatabase, expected_features: readonly algorithm_feature_name[]): Promise<void> {
  expect(await read_excluded_algorithm_features(filter_database)).toEqual(expected_features);
}

export const CHOSEN_GENRE = 'Action';
export const OTHER_GENRE = 'Drama';
export const NO_CHOSEN_VALUES: readonly string[] = [];
export const NO_FILTER_RECORDS: readonly algorithm_filter_record[] = [];

/** Value choices the store must refuse as a whole. */
export const REFUSED_VALUE_CHOICES = [
  { label: 'a value of a feature without named values', feature_name: ALGORITHM_FEATURES.weighted_score, value: CHOSEN_GENRE },
  { label: 'an empty value', feature_name: ALGORITHM_FEATURES.genres, value: '' },
] satisfies readonly { label: string; feature_name: algorithm_feature_name; value: string }[];

export async function expect_filter_records(filter_database: IDBDatabase, expected_records: readonly algorithm_filter_record[]): Promise<void> {
  expect(await read_algorithm_filter_records(filter_database)).toEqual(expected_records);
}

export function choose_genre(filter_database: IDBDatabase, genre: string, choice: value_choice): Promise<void> {
  return set_algorithm_value_choice(filter_database, ALGORITHM_FEATURES.genres, genre, choice);
}

export function expect_genre_choices(filter_database: IDBDatabase, included_values: readonly string[], excluded_values: readonly string[]): Promise<void> {
  const genre_record = {
    ...filter_record_of(ALGORITHM_FEATURES.genres, FEATURES_INCLUDED),
    included_values: [...included_values],
    excluded_values: [...excluded_values],
  };
  return expect_filter_records(filter_database, [genre_record]);
}

export function exclude_genres(filter_database: IDBDatabase): Promise<void> {
  return set_algorithm_features_excluded(filter_database, GENRES_ONLY, FEATURES_EXCLUDED);
}

export async function switch_genres_off_and_on(filter_database: IDBDatabase): Promise<void> {
  await exclude_genres(filter_database);
  await set_algorithm_features_excluded(filter_database, GENRES_ONLY, FEATURES_INCLUDED);
}

/** The records of the given excluded features, as the store keeps them. */
export function exclusion_records_of(excluded_features: readonly algorithm_feature_name[]): algorithm_filter_record[] {
  return excluded_features.map((excluded_feature) => filter_record_of(excluded_feature, true));
}

function run_filter_transaction<filter_work_output>(
  filter_database: IDBDatabase,
  filter_access: transaction_mode,
  filter_work: (filter_transaction: IDBTransaction) => Promise<filter_work_output>,
): Promise<filter_work_output> {
  return run_transaction({ database: filter_database, store_names: [ALGORITHM_FILTER_STORE_NAME], mode: filter_access, work: filter_work });
}

/** The exclusion records read through the in-transaction primitive, in a read transaction of its own. */
export function read_filter_through_transaction(filter_database: IDBDatabase): Promise<algorithm_filter_record[]> {
  return run_filter_transaction(filter_database, TRANSACTION_MODES.read, read_algorithm_filter_records_in_transaction);
}

/** Work that fails once the replacement is done, so the transaction around it must abort. */
export function fail_after_filter_replacement(): never {
  throw new Error(FILTER_ABORT_MESSAGE);
}

/** Replaces the exclusion records through the in-transaction primitive in a write transaction of its own, then runs the optional follow-up work in that transaction. */
export function replace_filter_through_transaction(
  filter_database: IDBDatabase,
  replacement_candidates: unknown,
  follow_up_work?: () => void,
): Promise<void> {
  return run_filter_transaction(filter_database, TRANSACTION_MODES.write, async (filter_transaction) => {
    await replace_algorithm_filter_records_in_transaction(filter_transaction, replacement_candidates);
    follow_up_work?.();
  });
}

function attempt_exclusion_replacement_with(
  replacement_candidates: unknown,
  follow_up_work?: () => void,
): (filter_database: IDBDatabase) => Promise<void> {
  return (filter_database) => replace_filter_through_transaction(filter_database, replacement_candidates, follow_up_work);
}

/** Replacements that must end with the stored exclusions unchanged, each as an attempt to run. */
export const REFUSED_EXCLUSION_REPLACEMENTS = [
  ...CORRUPT_FILTER_RECORDS.map((corrupt_filter) => ({
    label: corrupt_filter.label,
    attempt: attempt_exclusion_replacement_with([...exclusion_records_of(TAGS_ONLY), corrupt_filter.raw_record]),
  })),
  { label: 'feature names instead of records', attempt: attempt_exclusion_replacement_with(TAGS_ONLY) },
  {
    label: 'a failure after the exclusions replacement',
    attempt: attempt_exclusion_replacement_with(exclusion_records_of(TAGS_ONLY), fail_after_filter_replacement),
  },
] satisfies readonly { label: string; attempt: (filter_database: IDBDatabase) => Promise<void> }[];

/** Replacements that must succeed, with the excluded features expected afterwards. */
export const EXCLUSION_REPLACEMENT_OUTCOMES = [
  { label: 'the tags exclusion alone', replacement: exclusion_records_of(TAGS_ONLY), expected: TAGS_ONLY },
  { label: 'no exclusion records', replacement: exclusion_records_of(NO_EXCLUDED_FEATURES), expected: NO_EXCLUDED_FEATURES },
] satisfies readonly { label: string; replacement: readonly algorithm_filter_record[]; expected: readonly algorithm_feature_name[] }[];

/** Seeds the genres exclusion, expects the attempted replacement to be refused, and expects the seeded exclusion to be untouched. */
export async function expect_exclusion_replacement_refused(
  filter_database: IDBDatabase,
  refused_replacement: { readonly attempt: (filter_database: IDBDatabase) => Promise<void> },
): Promise<void> {
  await exclude_genres(filter_database);
  await expect(refused_replacement.attempt(filter_database)).rejects.toThrow();
  await expect_excluded_features(filter_database, GENRES_ONLY);
}
