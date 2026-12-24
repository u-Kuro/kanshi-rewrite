import * as valibot from 'valibot';
import { create_keyed_object_store, create_named_store_runner, request_result, TRANSACTION_MODES } from '../../../kernel';
import type { algorithm_feature_name } from '../core/algorithm_features';
import { ALGORITHM_FILTER_KEY_PATH, ALGORITHM_FILTER_STORE_NAME } from '../core/algorithm_filter_storage_constants';
import { algorithm_feature_names_schema, algorithm_filter_record_schema, algorithm_filter_records_schema } from '../core/algorithm_filter_record';
import type { algorithm_filter_record } from '../core/algorithm_filter_record';

const algorithm_filter_store_runner = create_named_store_runner(ALGORITHM_FILTER_STORE_NAME);

/** Runs inside the versionchange transaction of the app database. The feature name is the key, so a feature has at most one record. */
export function create_algorithm_filter_stores(database: IDBDatabase): void {
  create_keyed_object_store(database, ALGORITHM_FILTER_STORE_NAME, ALGORITHM_FILTER_KEY_PATH);
}

/** The excluded features in feature name order. Nothing stored means every feature is included. One corrupt record rejects the whole read. */
export async function read_excluded_algorithm_features(database: IDBDatabase): Promise<algorithm_feature_name[]> {
  const stored_filter_candidates: unknown[] = await algorithm_filter_store_runner.run(database, TRANSACTION_MODES.read, (filter_store) =>
    request_result(filter_store.getAll()),
  );
  return stored_filter_candidates.map(
    (stored_filter_candidate) => valibot.parse(algorithm_filter_record_schema, stored_filter_candidate).feature_name,
  );
}

/**
 * Sets whether the features are excluded from training, in one write transaction: all of them change or none does.
 * Excluding puts the record of each feature and including deletes it; a feature already in the wanted state is not an error.
 * A name the model does not know rejects the call before anything is written. A group toggle passes the members of the group.
 */
export async function set_algorithm_features_excluded(
  database: IDBDatabase,
  candidate_feature_names: readonly string[],
  is_excluded: boolean,
): Promise<void> {
  const checked_feature_names = valibot.parse(algorithm_feature_names_schema, candidate_feature_names);
  await algorithm_filter_store_runner.run(database, TRANSACTION_MODES.write, async (filter_store) => {
    await Promise.all(
      checked_feature_names.map((checked_feature_name) =>
        is_excluded
          ? request_result(filter_store.put({ feature_name: checked_feature_name }))
          : request_result(filter_store.delete(checked_feature_name)),
      ),
    );
  });
}

function filter_object_store_of(filter_transaction: IDBTransaction): IDBObjectStore {
  return filter_transaction.objectStore(ALGORITHM_FILTER_STORE_NAME);
}

/** The exclusion records inside a transaction the caller opened over this store, for a backup. The caller commits or aborts. One corrupt record rejects the read. */
export async function read_algorithm_filter_records_in_transaction(filter_transaction: IDBTransaction): Promise<algorithm_filter_record[]> {
  return valibot.parse(algorithm_filter_records_schema, await request_result(filter_object_store_of(filter_transaction).getAll()));
}

/**
 * Replaces every exclusion with the candidates inside a transaction the caller opened over this store, for a backup restore.
 * Every candidate is checked first, so a bad one throws before anything is written. Nothing is committed or aborted here: the caller decides.
 * The requests run in the order they are made, so the clear comes before the puts.
 */
export async function replace_algorithm_filter_records_in_transaction(filter_transaction: IDBTransaction, candidate_records: unknown): Promise<void> {
  const checked_filter_records = valibot.parse(algorithm_filter_records_schema, candidate_records);
  const exclusion_object_store = filter_object_store_of(filter_transaction);
  await Promise.all([
    request_result(exclusion_object_store.clear()),
    ...checked_filter_records.map((checked_filter_record) => request_result(exclusion_object_store.put(checked_filter_record))),
  ]);
}
