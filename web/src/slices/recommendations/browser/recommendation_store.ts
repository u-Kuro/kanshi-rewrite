import * as valibot from 'valibot';
import { run_transaction, create_keyed_object_store, TRANSACTION_MODES, request_puts, request_result, create_named_store_runner } from '../../../kernel';
import { affinity_ranking_record_schema } from '../core/affinity_ranking_record';
import type { affinity_ranking_record } from '../core/affinity_ranking_record';
import {
  recommendation_entry_records_schema,
  recommendation_summary_input_schema,
  recommendation_summary_record_schema,
} from '../core/recommendation_record';
import type { recommendation_entry_record, recommendation_summary_record } from '../core/recommendation_record';
import { title_items_record_schema, title_items_records_schema } from '../core/title_items_record';
import type { title_items_record } from '../core/title_items_record';
import {
  TITLE_ITEMS_KEY_PATH,
  TITLE_ITEMS_STORE_NAME,
  AFFINITY_RANKING_KEY_PATH,
  AFFINITY_RANKING_STORE_NAME,
  RECOMMENDATION_ENTRY_KEY_PATH,
  RECOMMENDATION_ENTRY_STORE_NAME,
  RECOMMENDATION_STORE_NAMES,
  RECOMMENDATION_SUMMARY_KEY,
  RECOMMENDATION_SUMMARY_KEY_PATH,
  RECOMMENDATION_SUMMARY_STORE_NAME,
} from '../core/recommendation_storage_constants';

/** Everything the model produced in its last run, as one consistent picture. No summary means no run has been stored yet. */
export interface stored_recommendations {
  readonly summary: recommendation_summary_record | null;
  readonly entries: readonly recommendation_entry_record[];
  readonly rankings: Readonly<affinity_ranking_record>;
}

/** Runs inside the versionchange transaction of the app database. The results are derived data, so a schema change discards them and the next run refills them. */
export function create_recommendation_stores(database: IDBDatabase): void {
  create_keyed_object_store(database, RECOMMENDATION_SUMMARY_STORE_NAME, RECOMMENDATION_SUMMARY_KEY_PATH);
  create_keyed_object_store(database, RECOMMENDATION_ENTRY_STORE_NAME, RECOMMENDATION_ENTRY_KEY_PATH);
  create_keyed_object_store(database, AFFINITY_RANKING_STORE_NAME, AFFINITY_RANKING_KEY_PATH);
  create_keyed_object_store(database, TITLE_ITEMS_STORE_NAME, TITLE_ITEMS_KEY_PATH);
}

function read_every_record(transaction: IDBTransaction, store_name: string): Promise<unknown[]> {
  return request_result(transaction.objectStore(store_name).getAll());
}

/** Empties a store, then puts the new records. Requests of one transaction run in the order they were made, so the clear comes first. */
function rewrite_store(transaction: IDBTransaction, store_name: string, records: readonly unknown[]): Promise<unknown>[] {
  const target_store = transaction.objectStore(store_name);
  return [request_result(target_store.clear()), ...request_puts(target_store, records)];
}

/** Reads the summary, every entry and every group ranking in one read transaction, so they always belong to the same run. One corrupt record rejects the whole read. */
export async function read_recommendations(app_database: IDBDatabase): Promise<stored_recommendations> {
  const read_candidates = await run_transaction({
    database: app_database,
    mode: TRANSACTION_MODES.read,
    store_names: RECOMMENDATION_STORE_NAMES,
    work: async (transaction) => {
      const summary_candidate: unknown = await request_result(
        transaction.objectStore(RECOMMENDATION_SUMMARY_STORE_NAME).get(RECOMMENDATION_SUMMARY_KEY),
      );
      const entry_candidates = await read_every_record(transaction, RECOMMENDATION_ENTRY_STORE_NAME);
      const ranking_candidates = await read_every_record(transaction, AFFINITY_RANKING_STORE_NAME);
      return { summary_candidate, entry_candidates, ranking_candidates };
    },
  });
  const stored_summary =
    read_candidates.summary_candidate === undefined ? null : valibot.parse(recommendation_summary_record_schema, read_candidates.summary_candidate);
  const stored_entries = valibot.parse(recommendation_entry_records_schema, read_candidates.entry_candidates);
  const stored_rankings = valibot.parse(affinity_ranking_record_schema, read_candidates.ranking_candidates);
  return { summary: stored_summary, entries: stored_entries, rankings: stored_rankings };
}

/** The items of one title as the stored run named them; null when that run had none for it. Read one title at a time, as the pool is large. */
export async function read_title_items(app_database: IDBDatabase, media_id: number): Promise<title_items_record | null> {
  const items_candidate = await create_named_store_runner(TITLE_ITEMS_STORE_NAME).run(app_database, TRANSACTION_MODES.read, (items_store): Promise<unknown> =>
    request_result(items_store.get(media_id)),
  );
  return items_candidate === undefined ? null : valibot.parse(title_items_record_schema, items_candidate);
}

/**
 * Replaces the whole last run in one write transaction: the old entries and rankings go, the new summary, entries and rankings are written, or
 * nothing changes. All arguments are parsed first, so a bad value rejects the call before anything is written. A media id twice in the entries is
 * a bad value, and so is a group name twice in the rankings.
 */
export async function replace_recommendations(
  app_database: IDBDatabase,
  candidate_summary: unknown,
  candidate_entries: unknown,
  candidate_rankings: unknown,
  candidate_title_items: unknown,
): Promise<void> {
  const checked_summary = valibot.parse(recommendation_summary_input_schema, candidate_summary);
  const checked_entries = valibot.parse(recommendation_entry_records_schema, candidate_entries);
  const checked_rankings = valibot.parse(affinity_ranking_record_schema, candidate_rankings);
  const checked_title_items = valibot.parse(title_items_records_schema, candidate_title_items);
  await run_transaction({
    database: app_database,
    mode: TRANSACTION_MODES.write,
    store_names: RECOMMENDATION_STORE_NAMES,
    work: async (transaction) => {
      const summary_store = transaction.objectStore(RECOMMENDATION_SUMMARY_STORE_NAME);
      const entry_writes = rewrite_store(transaction, RECOMMENDATION_ENTRY_STORE_NAME, checked_entries);
      const ranking_writes = rewrite_store(transaction, AFFINITY_RANKING_STORE_NAME, checked_rankings);
      const items_writes = rewrite_store(transaction, TITLE_ITEMS_STORE_NAME, checked_title_items);
      const summary_write = request_result(summary_store.put({ summary_key: RECOMMENDATION_SUMMARY_KEY, ...checked_summary }));
      await Promise.all([summary_write, ...entry_writes, ...ranking_writes, ...items_writes]);
    },
  });
}
