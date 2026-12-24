import * as valibot from 'valibot';
import { create_named_store_runner, request_result, storage_operation_error, DEFAULT_HIDDEN_MEDIA_MODE, type hidden_media_mode, type media_filter_record, type media_sort_choice } from '../../../kernel';
import {
  CATEGORY_RECORDS_STORE_NAME,
  FIRST_CATEGORY_POSITION,
  MINIMUM_CATEGORY_COUNT,
  NO_HIDDEN_MEDIA,
  POSITION_STEP,
} from '../core/categories_storage_constants';
import { category_record_schema, category_records_schema } from '../core/category_record';
import type { category_record } from '../core/category_record';

const categories_store_runner = create_named_store_runner(CATEGORY_RECORDS_STORE_NAME);
const UNKNOWN_CATEGORY_MESSAGE = 'The category does not exist';
const LAST_CATEGORY_MESSAGE = 'The last remaining category cannot be deleted';
const REORDER_MISMATCH_MESSAGE = 'The new order must list exactly the stored category ids, each once';

export class categories_storage_error extends storage_operation_error {
  override name = 'CategoriesStorageError';
}

/** What an unhide operation removed, so one undo can put it back. */
export interface hidden_snapshot_entry {
  readonly category_id: string;
  readonly hidden_media_ids: readonly number[];
}

export type hidden_snapshot = readonly hidden_snapshot_entry[];

/** A copy of a category also takes over the filters and sort of its source. */
export interface add_category_options extends Pick<category_record, 'media_filters' | 'sort_choice'> {
  readonly database: IDBDatabase;
  readonly category_id: string;
  readonly name: string;
  /** Hidden media ids the new category starts with: a copy keeps the hidden list of its source in the same write. */
  readonly hidden_media_ids?: readonly number[];
  readonly hidden_media_mode?: hidden_media_mode;
}

/** Hide and show share one shape: one media id in one category. */
export type media_in_category_action = (database: IDBDatabase, category_id: string, media_id: number) => Promise<category_record>;

/** What one change did to one stored record: the record as it was and as it is stored now. */
interface category_change_outcome {
  readonly previous_record: category_record;
  readonly stored_record: category_record;
}

type category_change = (current_record: category_record) => category_record;
type stored_records_work<write_result> = (category_store: IDBObjectStore, stored_records: category_record[]) => Promise<write_result>;

/** Runs inside the versionchange transaction of the app database. Keys are the category ids, kept outside the values. */
export function create_categories_stores(database: IDBDatabase): void {
  database.createObjectStore(CATEGORY_RECORDS_STORE_NAME);
}

function normalize_hidden_media_ids(media_ids: Iterable<number>): number[] {
  return [...new Set(media_ids)].sort((left_id, right_id) => left_id - right_id);
}

function check_category_record(record: category_record): category_record {
  return valibot.parse(category_record_schema, { ...record, hidden_media_ids: normalize_hidden_media_ids(record.hidden_media_ids) });
}

function compare_category_positions(left_record: category_record, right_record: category_record): number {
  if (left_record.position !== right_record.position) {
    return left_record.position - right_record.position;
  }
  return left_record.category_id.localeCompare(right_record.category_id);
}

async function read_category_records(category_store: IDBObjectStore): Promise<category_record[]> {
  const stored_candidates: unknown[] = await request_result(category_store.getAll());
  return stored_candidates.map((stored_candidate) => valibot.parse(category_record_schema, stored_candidate)).sort(compare_category_positions);
}

async function read_required_record(category_store: IDBObjectStore, category_id: string): Promise<category_record> {
  const stored_candidate: unknown = await request_result(category_store.get(category_id));
  if (stored_candidate === undefined) {
    throw new categories_storage_error(UNKNOWN_CATEGORY_MESSAGE);
  }
  return valibot.parse(category_record_schema, stored_candidate);
}

async function put_category_record(category_store: IDBObjectStore, record: category_record): Promise<category_record> {
  const checked_record = check_category_record(record);
  await request_result(category_store.put(checked_record, checked_record.category_id));
  return checked_record;
}

function categories_object_store_of(categories_transaction: IDBTransaction): IDBObjectStore {
  return categories_transaction.objectStore(CATEGORY_RECORDS_STORE_NAME);
}

/** The stored categories sorted by position, inside a transaction the caller opened over this store, for a backup. The caller commits or aborts. One corrupt record rejects the read. */
export function read_category_records_in_transaction(categories_transaction: IDBTransaction): Promise<category_record[]> {
  return read_category_records(categories_object_store_of(categories_transaction));
}

/**
 * Replaces every stored category with the candidates inside a transaction the caller opened over this store, for a backup restore.
 * Every candidate is checked first, so a bad one throws before anything is written. Nothing is committed or aborted here: the caller decides.
 * The requests run in the order they are made, so the clear comes before the puts.
 */
export async function replace_category_records_in_transaction(categories_transaction: IDBTransaction, candidate_records: unknown): Promise<void> {
  const checked_category_records = valibot.parse(category_records_schema, candidate_records);
  const categories_object_store = categories_object_store_of(categories_transaction);
  await Promise.all([
    request_result(categories_object_store.clear()),
    ...checked_category_records.map((checked_category_record) => put_category_record(categories_object_store, checked_category_record)),
  ]);
}

function put_changed_records(category_store: IDBObjectStore, records: readonly category_record[], change: category_change): Promise<category_record[]> {
  return Promise.all(records.map((record) => put_category_record(category_store, change(record))));
}

/** One write transaction that starts from every stored record, sorted by position. */
function write_with_stored_records<write_result>(database: IDBDatabase, work: stored_records_work<write_result>): Promise<write_result> {
  return categories_store_runner.write(database, async (category_store) => work(category_store, await read_category_records(category_store)));
}

function change_category(database: IDBDatabase, category_id: string, change: category_change): Promise<category_change_outcome> {
  return categories_store_runner.write(database, async (category_store) => {
    const previous_record = await read_required_record(category_store, category_id);
    const stored_record = await put_category_record(category_store, { ...change(previous_record), category_id });
    return { previous_record, stored_record };
  });
}

async function patch_category(
  database: IDBDatabase,
  category_id: string,
  make_patch: (current_record: category_record) => Partial<category_record>,
): Promise<category_record> {
  const change_outcome = await change_category(database, category_id, (current_record) => ({ ...current_record, ...make_patch(current_record) }));
  return change_outcome.stored_record;
}

function clear_hidden_media_ids(record: category_record): category_record {
  return { ...record, hidden_media_ids: [] };
}

function create_hidden_media_change(
  compute: (current_ids: readonly number[], media_id: number) => readonly number[],
): media_in_category_action {
  return (database, category_id, media_id) =>
    patch_category(database, category_id, (current_record) => ({ hidden_media_ids: [...compute(current_record.hidden_media_ids, media_id)] }));
}

function snapshot_of(record: category_record): hidden_snapshot_entry {
  return { category_id: record.category_id, hidden_media_ids: record.hidden_media_ids };
}

function is_same_id_set(stored_records: readonly category_record[], ordered_ids: readonly string[]): boolean {
  const requested_ids = new Set(ordered_ids);
  return (
    requested_ids.size === ordered_ids.length &&
    requested_ids.size === stored_records.length &&
    stored_records.every((record) => requested_ids.has(record.category_id))
  );
}

/** Every category, sorted by its explicit position. A stored record that fails its schema rejects the read. */
export function read_category_list(database: IDBDatabase): Promise<category_record[]> {
  return categories_store_runner.read(database, read_category_records);
}

async function append_category_record(
  category_store: IDBObjectStore,
  stored_records: readonly category_record[],
  options: add_category_options,
): Promise<category_record> {
  const last_record = stored_records[stored_records.length - POSITION_STEP];
  const new_record = check_category_record({
    category_id: options.category_id,
    name: options.name,
    position: last_record === undefined ? FIRST_CATEGORY_POSITION : last_record.position + POSITION_STEP,
    hidden_media_ids: [...(options.hidden_media_ids ?? [])],
    hidden_media_mode: options.hidden_media_mode ?? DEFAULT_HIDDEN_MEDIA_MODE,
    media_filters: options.media_filters,
    sort_choice: options.sort_choice,
  });
  await request_result(category_store.add(new_record, new_record.category_id));
  return new_record;
}

/** Appends one category after the last position, with the hidden media ids it is given (none by default). An id that is already stored aborts the write. */
export function add_category(options: add_category_options): Promise<category_record> {
  return write_with_stored_records(options.database, (category_store, stored_records) => append_category_record(category_store, stored_records, options));
}

/** The stored categories; the given one is stored first when there are too few. One transaction, so two tabs never add two. */
export function ensure_category_list(options: add_category_options): Promise<category_record[]> {
  return write_with_stored_records(options.database, async (category_store, stored_records) =>
    stored_records.length >= MINIMUM_CATEGORY_COUNT ? stored_records : [await append_category_record(category_store, stored_records, options)],
  );
}


/** One stored field of one category, set from the value the caller chose. */
function create_category_field_change<field_value>(patch_from: (chosen_value: field_value) => Partial<category_record>) {
  return (database: IDBDatabase, category_id: string, chosen_value: field_value): Promise<category_record> =>
    patch_category(database, category_id, () => patch_from(chosen_value));
}

export const rename_category = create_category_field_change((new_name: string) => ({ name: new_name }));

/** Stores the mode in which one category reads its hidden list (D39). */
export const set_category_hidden_media_mode = create_category_field_change((chosen_mode: hidden_media_mode) => ({ hidden_media_mode: chosen_mode }));

export const set_category_media_filters = create_category_field_change((chosen_filters: media_filter_record) => ({ media_filters: chosen_filters }));

export const set_category_sort_choice = create_category_field_change((chosen_sort: media_sort_choice) => ({ sort_choice: chosen_sort }));

/** Refuses to delete the last remaining category (the old app did the same). */
export async function delete_category(database: IDBDatabase, category_id: string): Promise<void> {
  await categories_store_runner.write(database, async (category_store) => {
    await read_required_record(category_store, category_id);
    const stored_count = await request_result(category_store.count());
    if (stored_count <= MINIMUM_CATEGORY_COUNT) {
      throw new categories_storage_error(LAST_CATEGORY_MESSAGE);
    }
    await request_result(category_store.delete(category_id));
  });
}

/** The list must hold exactly the stored ids, each once; positions become the list indexes in one transaction. */
export async function reorder_categories(database: IDBDatabase, ordered_category_ids: readonly string[]): Promise<void> {
  await write_with_stored_records(database, async (category_store, stored_records) => {
    if (!is_same_id_set(stored_records, ordered_category_ids)) {
      throw new categories_storage_error(REORDER_MISMATCH_MESSAGE);
    }
    const requested_index_by_id = new Map(ordered_category_ids.map((category_id, requested_index) => [category_id, requested_index]));
    await put_changed_records(category_store, stored_records, (record) => ({
      ...record,
      position: requested_index_by_id.get(record.category_id) ?? FIRST_CATEGORY_POSITION,
    }));
  });
}

/** Adds one media id to the hidden list of one category. The list stays free of duplicates and in ascending order. */
export const hide_media_in_category = create_hidden_media_change((current_ids, media_id) => [...current_ids, media_id]);

/** Removes one media id from the hidden list of one category. */
export const show_media_in_category = create_hidden_media_change((current_ids, media_id) =>
  current_ids.filter((hidden_id) => hidden_id !== media_id),
);

/** Clears one hidden list and returns what it held, for the undo. */
export async function unhide_all_in_category(database: IDBDatabase, category_id: string): Promise<hidden_snapshot> {
  const change_outcome = await change_category(database, category_id, clear_hidden_media_ids);
  return [snapshot_of(change_outcome.previous_record)];
}

/** Clears every hidden list and returns the lists that were not empty, for the undo. */
export function unhide_everything(database: IDBDatabase): Promise<hidden_snapshot> {
  return write_with_stored_records(database, async (category_store, stored_records) => {
    const hiding_records = stored_records.filter((record) => record.hidden_media_ids.length > NO_HIDDEN_MEDIA);
    await put_changed_records(category_store, hiding_records, clear_hidden_media_ids);
    return hiding_records.map(snapshot_of);
  });
}

/** Undo: puts the snapshot ids back next to anything hidden since, and skips categories deleted since. */
export function restore_hidden_snapshot(database: IDBDatabase, snapshot: hidden_snapshot): Promise<void> {
  const restored_ids_by_category = new Map(snapshot.map((entry) => [entry.category_id, entry.hidden_media_ids] as const));
  return write_with_stored_records(database, async (category_store, stored_records) => {
    const restorable_records = stored_records.filter((record) => restored_ids_by_category.has(record.category_id));
    await put_changed_records(category_store, restorable_records, (record) => ({
      ...record,
      hidden_media_ids: [...record.hidden_media_ids, ...(restored_ids_by_category.get(record.category_id) ?? [])],
    }));
  });
}
