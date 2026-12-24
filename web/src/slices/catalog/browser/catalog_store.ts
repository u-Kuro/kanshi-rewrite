import type { tag_collection } from '../core/tag_collection';
import { TAG_COLLECTION_META_KEY } from '../core/tag_collection_constants';
import * as valibot from 'valibot';
import { create_keyed_object_store, request_result, read_stored_value, run_transaction, storage_operation_error, TRANSACTION_MODES } from '../../../kernel';
import type { transaction_mode } from '../../../kernel';
import { generation_schema, media_id_schema, sync_mark_schema } from '../core/catalog_record';
import type { catalog_batch_record } from '../core/catalog_record';
import {
  ACTIVE_GENERATION_META_KEY,
  CATALOG_META_STORE_NAME,
  GENERATION_FIELD_NAME,
  GENERATION_STEP,
  MEDIA_ID_FIELD_NAME,
  MINIMUM_MEDIA_ID,
  RECHECK_POSITION_META_KEY,
  NO_ACTIVE_GENERATION,
  NO_CATALOG_TO_UPDATE_MESSAGE,
  SYNC_MARK_META_KEY,
  UPDATED_AT_INDEX_NAME,
  UPDATED_AT_KEY_PATH,
} from '../core/catalog_storage_constants';
import { ALL_RECORD_STORE_NAMES, CATALOG_STORE_KINDS, record_store_name_of } from '../core/catalog_store_kind';
import type { catalog_store_kind } from '../core/catalog_store_kind';

const FLIP_REFUSED_MESSAGE = 'Another import made its catalog generation active first';

/** One import: batches of either store kind are written under a new generation and all become readable at once when flip succeeds. */
export type catalog_batch_writer = <value>(store_kind: catalog_store_kind, records: readonly catalog_batch_record<value>[]) => Promise<void>;

export interface catalog_import {
  readonly generation: number;
  readonly write_batch: catalog_batch_writer;
  /** Makes the generation readable, with the sync mark of its data in the same transaction. */
  readonly flip: (sync_mark?: number) => Promise<void>;
}

/** Which stores one transaction touches and whether it may write. */
interface catalog_transaction_scope {
  readonly store_names: readonly string[];
  readonly mode: transaction_mode;
}

function build_scope(store_names: readonly string[], mode: transaction_mode): catalog_transaction_scope {
  return { store_names, mode };
}

const META_STORE_NAMES = [CATALOG_META_STORE_NAME];
const NO_EXTRA_STORE_NAMES: readonly string[] = [];
const ALL_STORE_NAMES = [...ALL_RECORD_STORE_NAMES, ...META_STORE_NAMES];
const READ_META_SCOPE = build_scope(META_STORE_NAMES, TRANSACTION_MODES.read);
const WRITE_ALL_STORES_SCOPE = build_scope(ALL_STORE_NAMES, TRANSACTION_MODES.write);
const WRITE_META_SCOPE = build_scope(META_STORE_NAMES, TRANSACTION_MODES.write);
const READ_ALL_STORES_SCOPE = build_scope(ALL_STORE_NAMES, TRANSACTION_MODES.read);

/** The scope of one record store, plus any extra stores the transaction also reads or writes. */
function build_kind_scope(store_kind: catalog_store_kind, mode: transaction_mode, extra_store_names: readonly string[]): catalog_transaction_scope {
  return build_scope([record_store_name_of(store_kind), ...extra_store_names], mode);
}

function run_in_scope<result>(
  database: IDBDatabase,
  scope: catalog_transaction_scope,
  work: (transaction: IDBTransaction) => Promise<result>,
): Promise<result> {
  return run_transaction({ ...scope, database, work });
}

function open_store(transaction: IDBTransaction, store_name: string): IDBObjectStore {
  return transaction.objectStore(store_name);
}

/** Call inside a versionchange transaction. The catalog is rebuildable data, so it has no migration steps of its own. */
export function create_catalog_stores(database: IDBDatabase): void {
  const entry_store_name = record_store_name_of(CATALOG_STORE_KINDS.entries);
  for (const record_store_name of ALL_RECORD_STORE_NAMES) {
    const records_store = create_keyed_object_store(database, record_store_name, [GENERATION_FIELD_NAME, MEDIA_ID_FIELD_NAME]);
    if (record_store_name === entry_store_name) {
      records_store.createIndex(UPDATED_AT_INDEX_NAME, [GENERATION_FIELD_NAME, UPDATED_AT_KEY_PATH]);
    }
  }
  database.createObjectStore(CATALOG_META_STORE_NAME);
}

/** Every record key of one generation. */
export function generation_key_range(generation: number): IDBKeyRange {
  return IDBKeyRange.bound([generation], [generation + GENERATION_STEP], false, true);
}

async function read_meta_number_in(
  transaction: IDBTransaction,
  meta_key: string,
  number_schema: valibot.GenericSchema<unknown, number>,
): Promise<number | undefined> {
  const stored_number = await read_stored_value(transaction, CATALOG_META_STORE_NAME, meta_key);
  return stored_number === undefined ? undefined : valibot.parse(number_schema, stored_number);
}

export async function read_generation_in(transaction: IDBTransaction): Promise<number> {
  return (await read_meta_number_in(transaction, ACTIVE_GENERATION_META_KEY, generation_schema)) ?? NO_ACTIVE_GENERATION;
}

export function read_sync_mark_in(transaction: IDBTransaction): Promise<number | undefined> {
  return read_meta_number_in(transaction, SYNC_MARK_META_KEY, sync_mark_schema);
}

async function put_meta_value_in(transaction: IDBTransaction, meta_key: string, meta_value: number | tag_collection): Promise<void> {
  await request_result(open_store(transaction, CATALOG_META_STORE_NAME).put(meta_value, meta_key));
}

async function delete_generations_other_than(transaction: IDBTransaction, kept_generation: number): Promise<void> {
  const older_generations = IDBKeyRange.upperBound([kept_generation], true);
  const newer_generations = IDBKeyRange.lowerBound([kept_generation + GENERATION_STEP]);
  const deletions = ALL_RECORD_STORE_NAMES.flatMap((record_store_name) => {
    const records_store = open_store(transaction, record_store_name);
    return [request_result(records_store.delete(older_generations)), request_result(records_store.delete(newer_generations))];
  });
  await Promise.all(deletions);
}

export function read_active_generation(database: IDBDatabase): Promise<number> {
  return run_in_scope(database, READ_META_SCOPE, read_generation_in);
}

/** Reads one record of the active generation from one store; the generation and the record are read in the same transaction. */
export async function read_catalog_record<value>(
  database: IDBDatabase,
  store_kind: catalog_store_kind,
  media_id: number,
  value_schema: valibot.GenericSchema<unknown, value>,
): Promise<value | undefined> {
  const stored_record = await run_in_scope(database, build_kind_scope(store_kind, TRANSACTION_MODES.read, META_STORE_NAMES), async (transaction) => {
    const active_generation = await read_generation_in(transaction);
    const record_key = [active_generation, media_id];
    return request_result<unknown>(open_store(transaction, record_store_name_of(store_kind)).get(record_key));
  });
  return stored_record === undefined ? undefined : valibot.parse(build_stored_record_schema(value_schema), stored_record).value;
}

function build_stored_record_schema<value>(value_schema: valibot.GenericSchema<unknown, value>) {
  return valibot.strictObject({ generation: generation_schema, media_id: media_id_schema, value: value_schema });
}

export function parse_stored_values<value>(stored_records: readonly unknown[], value_schema: valibot.GenericSchema<unknown, value>): value[] {
  const stored_record_schema = build_stored_record_schema(value_schema);
  return stored_records.map((stored_record) => valibot.parse(stored_record_schema, stored_record).value);
}

/** The stored records of the active generation in every record store, read in one transaction so they come from one import. */
export function read_active_stored_records(database: IDBDatabase): Promise<Readonly<Record<catalog_store_kind, readonly unknown[]>>> {
  return run_in_scope(database, READ_ALL_STORES_SCOPE, async (transaction) => {
    const active_range = generation_key_range(await read_generation_in(transaction));
    const read_store = (store_kind: catalog_store_kind) =>
      request_result<unknown[]>(open_store(transaction, record_store_name_of(store_kind)).getAll(active_range));
    const [entries, details] = await Promise.all([read_store(CATALOG_STORE_KINDS.entries), read_store(CATALOG_STORE_KINDS.details)]);
    return { [CATALOG_STORE_KINDS.entries]: entries, [CATALOG_STORE_KINDS.details]: details };
  });
}

type active_generation_work<output> = (transaction: IDBTransaction, active_generation: number) => Promise<output>;

/** One write transaction over every store, with the active generation read inside it. */
function write_with_active_generation<output>(database: IDBDatabase, work: active_generation_work<output>): Promise<output> {
  return run_in_scope(database, WRITE_ALL_STORES_SCOPE, async (transaction) => work(transaction, await read_generation_in(transaction)));
}

/** Removes every generation except the active one from every store: old ones after a flip, leftovers of imports that never flipped. */
export function delete_inactive_generations(database: IDBDatabase): Promise<void> {
  return write_with_active_generation(database, delete_generations_other_than);
}

export interface catalog_update_batch {
  readonly store_kind: catalog_store_kind;
  readonly records: readonly catalog_batch_record<unknown>[];
}

/** Throws before any transaction opens when a record has no valid media id. */
function checked_batch({ store_kind, records }: catalog_update_batch): catalog_update_batch {
  return { store_kind, records: records.map((record) => ({ media_id: valibot.parse(media_id_schema, record.media_id), value: record.value })) };
}

async function put_generation_batch(transaction: IDBTransaction, generation: number, batch: catalog_update_batch): Promise<void> {
  const records_store = open_store(transaction, record_store_name_of(batch.store_kind));
  await Promise.all(batch.records.map((record) => request_result(records_store.put({ generation, ...record }))));
}

/** The mark describes the data it came with: data without one must not keep the mark of what it replaces. */
async function replace_sync_mark_in(transaction: IDBTransaction, sync_mark: number | undefined): Promise<void> {
  if (sync_mark === undefined) {
    await request_result(open_store(transaction, CATALOG_META_STORE_NAME).delete(SYNC_MARK_META_KEY));
  } else {
    await put_meta_value_in(transaction, SYNC_MARK_META_KEY, sync_mark);
  }
}

/** Where the next re-check of old ids starts. */
export async function read_recheck_position(database: IDBDatabase): Promise<number> {
  const stored_position = await run_in_scope(database, READ_META_SCOPE, (transaction) =>
    read_meta_number_in(transaction, RECHECK_POSITION_META_KEY, media_id_schema),
  );
  return stored_position ?? MINIMUM_MEDIA_ID;
}

/** Where syncing stands. A field that is left out keeps what is stored. */
export interface catalog_sync_positions {
  readonly sync_mark?: number;
  readonly recheck_first_media_id?: number;
}

/** Writes changed and new records, and the given sync positions, in one transaction: all become readable, or none (ACID). */
export async function upsert_into_active_catalog(
  database: IDBDatabase,
  batches: readonly catalog_update_batch[],
  positions: catalog_sync_positions = {},
): Promise<void> {
  const valid_batches = batches.map(checked_batch);
  await write_with_active_generation(database, async (transaction, generation) => {
    if (generation === NO_ACTIVE_GENERATION) {
      throw new storage_operation_error(NO_CATALOG_TO_UPDATE_MESSAGE);
    }
    await Promise.all(valid_batches.map((batch) => put_generation_batch(transaction, generation, batch)));
    const position_numbers = [
      [SYNC_MARK_META_KEY, positions.sync_mark],
      [RECHECK_POSITION_META_KEY, positions.recheck_first_media_id],
    ] as const;
    for (const [meta_key, position_number] of position_numbers) {
      if (position_number !== undefined) {
        await put_meta_value_in(transaction, meta_key, position_number);
      }
    }
  });
}

/** Starts an import under the next generation. Leftovers of an earlier abandoned import are removed from every store first. */
export async function begin_catalog_import(database: IDBDatabase): Promise<catalog_import> {
  const generation = await write_with_active_generation(database, async (transaction, previous_generation) => {
    await delete_generations_other_than(transaction, previous_generation);
    return previous_generation + GENERATION_STEP;
  });

  const write_batch: catalog_batch_writer = async (store_kind, records) => {
    const valid_batch = checked_batch({ store_kind, records });
    const scope = build_kind_scope(store_kind, TRANSACTION_MODES.write, NO_EXTRA_STORE_NAMES);
    await run_in_scope(database, scope, (transaction) => put_generation_batch(transaction, generation, valid_batch));
  };

  /** One transaction: the entries, the details and their sync mark become readable together (ACID). */
  async function flip(sync_mark?: number): Promise<void> {
    await run_in_scope(database, WRITE_META_SCOPE, async (transaction) => {
      const current_generation = await read_generation_in(transaction);
      if (current_generation + GENERATION_STEP !== generation) {
        throw new storage_operation_error(FLIP_REFUSED_MESSAGE);
      }
      await put_meta_value_in(transaction, ACTIVE_GENERATION_META_KEY, generation);
      await replace_sync_mark_in(transaction, sync_mark);
    });
  }

  return { generation, write_batch, flip };
}

/** What every published import reports. */
export interface published_catalog {
  readonly generation: number;
  /** Set when the replaced generation could not be deleted; the next import deletes it. */
  readonly cleanup_failure_detail: string | undefined;
}

/**
 * Makes the finished import readable, then deletes the generation it replaced. The new catalog is already live by then,
 * so a failed cleanup must not fail the import: its detail is returned and the next import deletes the leftovers.
 */
export async function publish_catalog_import<import_report extends object>(
  database: IDBDatabase,
  finished_import: catalog_import,
  report: import_report,
  sync_mark: number | undefined,
): Promise<import_report & published_catalog> {
  await finished_import.flip(sync_mark);
  const cleanup_failure_detail = await delete_inactive_generations(database).then(
    () => undefined,
    (cleanup_failure: unknown) => String(cleanup_failure),
  );
  return { ...report, generation: finished_import.generation, cleanup_failure_detail };
}

/** False until the first catalog has been published, so startup knows it has to fetch one. */
export async function has_readable_catalog(database: IDBDatabase): Promise<boolean> {
  return (await read_active_generation(database)) !== NO_ACTIVE_GENERATION;
}

/** The stored tag copy as it is; the caller checks its shape. */
export function read_catalog_tag_collection(database: IDBDatabase): Promise<unknown> {
  return run_in_scope(database, READ_META_SCOPE, (transaction) => read_stored_value(transaction, CATALOG_META_STORE_NAME, TAG_COLLECTION_META_KEY));
}

export async function write_catalog_tag_collection(database: IDBDatabase, collection: tag_collection): Promise<void> {
  await run_in_scope(database, WRITE_META_SCOPE, (transaction) => put_meta_value_in(transaction, TAG_COLLECTION_META_KEY, collection));
}
