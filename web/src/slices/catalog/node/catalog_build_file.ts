import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import {
  CONTAINER_KIND_INITIAL_DATA,
  LINE_FEED,
  SUPPORTED_CONTAINER_FORMAT_VERSIONS,
  write_serialized_container_lines,
  type container_manifest_line,
  type serialized_record_stream,
} from '../../../kernel';
import { fetch_sync_mark, read_all_media_updates, read_whole_catalog, type catalog_read_options } from '../core/catalog_reading';
import { DEPLOYED_INITIAL_DATA_FILE_NAME, INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import type { adapted_media_object } from '../core/media_object_adapter';
import { synchronous_page_receiver, type media_run_summary } from '../core/media_page_fetch';
import { MEDIA_PAGE_QUERY } from '../core/media_page_query';
import { FULL_BUILD_REASON, PARTIAL_FILE_SUFFIX, RELEASE_LABEL_MONTH_LENGTH } from './catalog_build_constants';
import { create_catalog_records, read_previous_catalog, type catalog_records } from './catalog_previous_file';

export interface catalog_file_build_options
  extends Omit<catalog_read_options, 'receive_page_entries'>, Pick<container_manifest_line, 'release_label' | 'written_by_release_number'> {
  readonly output_directory: string;
  /** The published file to bring up to date. Left out, the whole catalog is read. */
  readonly previous_file_path?: string;
}

export interface catalog_file_build_result extends media_run_summary, Pick<container_manifest_line, 'record_counts'> {
  readonly file_path: string;
  /** Null when only what changed was read. */
  readonly full_build_reason: full_build_reason | null;
}

type full_build_reason = (typeof FULL_BUILD_REASON)[keyof typeof FULL_BUILD_REASON];
type previous_catalog = Awaited<ReturnType<typeof read_previous_catalog>>;

interface catalog_reading extends media_run_summary {
  readonly records: catalog_records;
}

function* with_line_feeds(lines: Iterable<string>): Generator<string, void, undefined> {
  for (const line of lines) {
    yield line + LINE_FEED;
  }
}

function* list_records(record_texts_by_kind: ReadonlyMap<string, readonly string[]>): serialized_record_stream {
  for (const [record_kind, record_texts] of record_texts_by_kind) {
    for (const record_text of record_texts) {
      yield { record_kind, record_text };
    }
  }
}

/** Replaces the file in one step (ACID): readers see the old whole file or the new whole file. */
async function replace_gzip_file(file_path: string, lines: Iterable<string>): Promise<void> {
  const partial_path = file_path + PARTIAL_FILE_SUFFIX;
  try {
    await pipeline(with_line_feeds(lines), createGzip(), createWriteStream(partial_path, { flush: true }));
    await rename(partial_path, file_path);
  } finally {
    await rm(partial_path, { force: true });
  }
}

function add_entries({ entry_texts, details_texts }: catalog_records, page_entries: readonly adapted_media_object[]): void {
  for (const { entry, details } of page_entries) {
    entry_texts.set(entry.media_id, JSON.stringify(entry));
    details_texts.set(details.media_id, JSON.stringify(details));
  }
}

/** By media id, so that the same data always makes the same file, however it was read. */
function texts_by_media_id(record_texts: ReadonlyMap<number, string>): string[] {
  return [...record_texts].sort(([first_media_id], [second_media_id]) => first_media_id - second_media_id).map(([, record_text]) => record_text);
}

async function read_full_catalog(options: catalog_file_build_options): Promise<catalog_reading> {
  const records = create_catalog_records();
  const summary = await read_whole_catalog({
    ...options,
    receive_page_entries: synchronous_page_receiver((page_entries) => {
      add_entries(records, page_entries);
    }),
  });
  return { ...summary, records };
}

/** The earlier records with everything that changed since; undefined when too much changed to page through. */
async function read_changed_catalog(options: catalog_file_build_options, previous: previous_catalog): Promise<catalog_reading | undefined> {
  const { records, watermark } = previous;
  const updated_types = await read_all_media_updates({ ...options, watermark });
  if (updated_types === undefined) {
    return undefined;
  }
  for (const { entries } of updated_types) {
    add_entries(records, entries);
  }
  return {
    records,
    degraded: updated_types.some(({ degraded }) => degraded),
    page_reports: updated_types.flatMap(({ page_reports }) => page_reports),
  };
}

interface previous_choice {
  /** Left out when the earlier file cannot be built on. */
  readonly previous?: previous_catalog;
  /** Why the whole catalog is read, should it come to that. */
  readonly full_build_reason: full_build_reason;
}

async function choose_previous_catalog(options: catalog_file_build_options): Promise<previous_choice> {
  const { previous_file_path } = options;
  if (previous_file_path === undefined || !existsSync(previous_file_path)) {
    return { full_build_reason: FULL_BUILD_REASON.no_previous_file };
  }
  if (options.last_media_id !== undefined) {
    return { full_build_reason: FULL_BUILD_REASON.limited_run };
  }
  let previous: previous_catalog;
  try {
    previous = await read_previous_catalog(previous_file_path);
  } catch (read_error) {
    // A full build does not depend on the earlier file, so a damaged one only costs requests.
    options.log_error_messages([String(read_error)]);
    return { full_build_reason: FULL_BUILD_REASON.unusable_previous_file };
  }
  if (previous.manifest.query_revision !== MEDIA_PAGE_QUERY.query_revision) {
    return { full_build_reason: FULL_BUILD_REASON.changed_query };
  }
  // The first build of each month reads everything again: it drops removed media and renews counts that change silently.
  const is_same_month = previous.manifest.release_label.slice(0, RELEASE_LABEL_MONTH_LENGTH) === options.release_label.slice(0, RELEASE_LABEL_MONTH_LENGTH);
  return is_same_month
    ? { previous, full_build_reason: FULL_BUILD_REASON.too_many_changes }
    : { full_build_reason: FULL_BUILD_REASON.new_month };
}

async function read_catalog(options: catalog_file_build_options) {
  const { previous, full_build_reason } = await choose_previous_catalog(options);
  const changed = previous === undefined ? undefined : await read_changed_catalog(options, previous);
  return changed === undefined ? { ...(await read_full_catalog(options)), full_build_reason } : { ...changed, full_build_reason: null };
}

/** Builds initial_data.gzip from AniList. A failed run writes nothing and leaves an earlier file as it was. */
export async function build_catalog_file(options: catalog_file_build_options): Promise<catalog_file_build_result> {
  // Asked before anything is read, so whatever changes during the run is read again next time.
  const latest_updated_at = await fetch_sync_mark(options);
  const { records, page_reports, degraded, full_build_reason } = await read_catalog(options);
  // In the order the importer reads them.
  const record_texts_by_kind = new Map<string, readonly string[]>([
    [INITIAL_DATA_RECORD_KINDS.catalog_sync_mark, [JSON.stringify({ latest_updated_at })]],
    [INITIAL_DATA_RECORD_KINDS.media_entry, texts_by_media_id(records.entry_texts)],
    [INITIAL_DATA_RECORD_KINDS.media_entry_details, texts_by_media_id(records.details_texts)],
  ]);
  const manifest: container_manifest_line = {
    kind: CONTAINER_KIND_INITIAL_DATA,
    format_version: SUPPORTED_CONTAINER_FORMAT_VERSIONS[0],
    release_label: options.release_label,
    written_by_release_number: options.written_by_release_number,
    record_counts: Object.fromEntries([...record_texts_by_kind].map(([record_kind, record_texts]) => [record_kind, record_texts.length])),
    query_revision: MEDIA_PAGE_QUERY.query_revision,
  };
  await mkdir(options.output_directory, { recursive: true });
  const file_path = path.join(options.output_directory, DEPLOYED_INITIAL_DATA_FILE_NAME);
  await replace_gzip_file(file_path, write_serialized_container_lines(manifest, list_records(record_texts_by_kind)));
  return { page_reports, degraded, full_build_reason, record_counts: manifest.record_counts, file_path };
}
