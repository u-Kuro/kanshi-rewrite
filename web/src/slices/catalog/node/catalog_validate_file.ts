import * as valibot from 'valibot';
import { CONTAINER_KIND_INITIAL_DATA, MEDIA_FIELD_NAMES, open_container, number_record_schema } from '../../../kernel';
import { sync_mark_record_schema } from '../core/catalog_record';
import { INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import { media_entry_details_record_schema } from '../core/media_entry_details_record';
import { media_entry_record_schema } from '../core/media_entry_record';
import { MINIMUM_RECORD_COUNT_RATIO } from './catalog_build_constants';
import { read_gzip_file_lines } from './catalog_file_bytes';

const RECORD_SCHEMAS: ReadonlyMap<string, valibot.GenericSchema<unknown, object>> = new Map<string, valibot.GenericSchema<unknown, object>>([
  [INITIAL_DATA_RECORD_KINDS.catalog_sync_mark, sync_mark_record_schema],
  [INITIAL_DATA_RECORD_KINDS.media_entry, media_entry_record_schema],
  [INITIAL_DATA_RECORD_KINDS.media_entry_details, media_entry_details_record_schema],
]);

/** Only what the count gate needs, so that an earlier file of any format version can be read. */
const counted_header_schema = valibot.looseObject({
  format_version: valibot.number(),
  record_counts: number_record_schema,
});

export class catalog_validation_error extends Error {
  public override readonly name = 'catalog_validation_error';
}

async function read_counted_header(file_path: string): Promise<valibot.InferOutput<typeof counted_header_schema>> {
  for await (const first_line of read_gzip_file_lines(file_path)) {
    return valibot.parse(counted_header_schema, JSON.parse(first_line));
  }
  throw new catalog_validation_error(`${file_path} is empty`);
}

export interface catalog_validation_options {
  readonly file_path: string;
  /** The published file this one would replace. Left out when nothing is published yet. */
  readonly previous_file_path?: string;
}

type opened_container = Awaited<ReturnType<typeof open_container>>;

export interface checked_record_line {
  readonly record_kind: string;
  /** The record as the file holds it. */
  readonly record: unknown;
  /** The same record as its schema reads it. */
  readonly checked_record: object;
}

/** Yields every record that passes its schema; throws at the first one that does not, or that repeats a media id. */
async function* check_records(records: opened_container['records']): AsyncGenerator<checked_record_line, void, undefined> {
  const seen_media_keys = new Set<string>();
  for await (const { record_kind, record } of records) {
    const record_schema = RECORD_SCHEMAS.get(record_kind);
    if (record_schema === undefined) {
      throw new catalog_validation_error(`unknown record kind ${record_kind}`);
    }
    const checked_record = valibot.parse(record_schema, record);
    if (MEDIA_FIELD_NAMES.media_id in checked_record) {
      const media_key = `${record_kind} ${String(checked_record.media_id)}`;
      if (seen_media_keys.has(media_key)) {
        throw new catalog_validation_error(`repeated ${media_key}`);
      }
      seen_media_keys.add(media_key);
    }
    yield { record_kind, record, checked_record };
  }
}

/** Opens an initial data file; its records are checked as they are read. */
export async function open_checked_initial_data(file_path: string) {
  const { manifest, records } = await open_container(read_gzip_file_lines(file_path));
  if (manifest.kind !== CONTAINER_KIND_INITIAL_DATA) {
    throw new catalog_validation_error(`a ${manifest.kind} file is not initial data`);
  }
  return { manifest, checked_records: check_records(records) };
}

/** Counts are only comparable between files of one format version. */
async function check_record_counts(manifest: opened_container['manifest'], previous_file_path: string): Promise<void> {
  const previous_header = await read_counted_header(previous_file_path);
  if (previous_header.format_version !== manifest.format_version) {
    return;
  }
  for (const [record_kind, previous_count] of Object.entries(previous_header.record_counts)) {
    const new_count = manifest.record_counts[record_kind] ?? 0;
    if (new_count < previous_count * MINIMUM_RECORD_COUNT_RATIO) {
      throw new catalog_validation_error(`${record_kind} shrank from ${String(previous_count)} to ${String(new_count)}`);
    }
  }
}

/** Throws unless every record passes its schema, no media id repeats and no count shrank too far. */
export async function validate_catalog_file(options: catalog_validation_options): Promise<void> {
  const { manifest, checked_records } = await open_checked_initial_data(options.file_path);
  // Reading a record is what checks it.
  while ((await checked_records.next()).done !== true);
  if (options.previous_file_path !== undefined) {
    await check_record_counts(manifest, options.previous_file_path);
  }
}
