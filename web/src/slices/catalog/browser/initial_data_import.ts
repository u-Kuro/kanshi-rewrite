import * as valibot from 'valibot';
import {
  CONTAINER_FAILURE_REASONS,
  CONTAINER_KIND_INITIAL_DATA,
  container_format_error,
  open_container,
  read_gzip_byte_chunks,
  split_utf8_lines,
} from '../../../kernel';
import type { container_manifest_line, container_record_line, gzip_byte_chunk } from '../../../kernel';
import type { stage_progress } from '../../../kernel';
import { as_batch_record, sync_mark_record_schema, type catalog_batch_record } from '../core/catalog_record';
import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import type { catalog_store_kind } from '../core/catalog_store_kind';
import { IMPORT_BATCH_RECORD_COUNT, INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import { media_entry_details_record_schema } from '../core/media_entry_details_record';
import { media_entry_record_schema } from '../core/media_entry_record';
import { begin_catalog_import, publish_catalog_import, type published_catalog } from './catalog_store';
import type { catalog_import } from './catalog_store';

export interface initial_data_import_options {
  readonly database: IDBDatabase;
  /** The bytes of initial_data.gzip as they arrive. */
  readonly compressed_stream: ReadableStream<gzip_byte_chunk>;
  readonly progress: stage_progress;
}

export interface initial_data_import_result extends published_catalog {
  /** Records of kinds the web catalog does not keep, counted per kind. */
  readonly skipped_record_counts: ReadonlyMap<string, number>;
}

interface imported_record_kind {
  readonly store_kind: catalog_store_kind;
  readonly read_record: (raw_record: unknown) => catalog_batch_record<unknown>;
}

function build_record_kind(
  store_kind: catalog_store_kind,
  record_schema: valibot.GenericSchema<unknown, { readonly media_id: number }>,
): imported_record_kind {
  return {
    store_kind,
    read_record: (raw_record) => {
      return as_batch_record(valibot.parse(record_schema, raw_record));
    },
  };
}

const IMPORTED_RECORD_KINDS: ReadonlyMap<string, imported_record_kind> = new Map([
  [INITIAL_DATA_RECORD_KINDS.media_entry, build_record_kind(CATALOG_STORE_KINDS.entries, media_entry_record_schema)],
  [INITIAL_DATA_RECORD_KINDS.media_entry_details, build_record_kind(CATALOG_STORE_KINDS.details, media_entry_details_record_schema)],
]);

/** Refused before anything is written: another kind of file, or one that would leave the catalog empty. */
function require_catalog_manifest(manifest: container_manifest_line): void {
  if (manifest.kind !== CONTAINER_KIND_INITIAL_DATA) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.wrong_kind, `a ${manifest.kind} file is not initial data`, manifest.written_by_release_number);
  }
  if ((manifest.record_counts[INITIAL_DATA_RECORD_KINDS.media_entry] ?? 0) === 0) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.missing_records, 'the file holds no media entries', manifest.written_by_release_number);
  }
}

interface written_records {
  readonly skipped_record_counts: ReadonlyMap<string, number>;
  /** Undefined when the file carries none. */
  readonly sync_mark: number | undefined;
}

/** Writes the records batch by batch; only one batch is in memory at a time. */
async function write_records(
  records: AsyncIterable<container_record_line>,
  target_import: catalog_import,
  progress: stage_progress,
): Promise<written_records> {
  const pending_batches = new Map<catalog_store_kind, catalog_batch_record<unknown>[]>();
  const skipped_record_counts = new Map<string, number>();
  let pending_record_count = 0;
  let sync_mark: number | undefined;

  async function write_pending_batches(): Promise<void> {
    for (const [store_kind, pending_batch] of pending_batches) {
      await target_import.write_batch(store_kind, pending_batch);
    }
    pending_batches.clear();
    progress.tracker.record_completed_units(pending_record_count);
    pending_record_count = 0;
    progress.publish_progress();
  }

  for await (const record_line of records) {
    const record_kind = IMPORTED_RECORD_KINDS.get(record_line.record_kind);
    if (record_line.record_kind === INITIAL_DATA_RECORD_KINDS.catalog_sync_mark) {
      sync_mark = valibot.parse(sync_mark_record_schema, record_line.record).latest_updated_at;
    } else if (record_kind === undefined) {
      skipped_record_counts.set(record_line.record_kind, (skipped_record_counts.get(record_line.record_kind) ?? 0) + 1);
    } else {
      const pending_batch = pending_batches.get(record_kind.store_kind) ?? [];
      pending_batch.push(record_kind.read_record(record_line.record));
      pending_batches.set(record_kind.store_kind, pending_batch);
    }
    pending_record_count += 1;
    if (pending_record_count === IMPORT_BATCH_RECORD_COUNT) {
      await write_pending_batches();
    }
  }
  await write_pending_batches();
  return { skipped_record_counts, sync_mark };
}

/**
 * Imports initial_data.gzip as a new catalog generation (ACID): the new catalog becomes readable only after every
 * record passed its schema and the counts matched the manifest. Any failure before that leaves the old catalog.
 */
export async function import_initial_data(options: initial_data_import_options): Promise<initial_data_import_result> {
  const opened = await open_container(split_utf8_lines(read_gzip_byte_chunks(options.compressed_stream)));
  require_catalog_manifest(opened.manifest);
  const total_record_count = Object.values(opened.manifest.record_counts).reduce((counted, declared) => counted + declared, 0);
  options.progress.tracker.set_total_units(total_record_count);
  const target_import = await begin_catalog_import(options.database);
  const { skipped_record_counts, sync_mark } = await write_records(opened.records, target_import, options.progress);
  return publish_catalog_import(options.database, target_import, { skipped_record_counts }, sync_mark);
}
