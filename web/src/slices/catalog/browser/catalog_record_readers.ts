import { CATALOG_STORE_KINDS } from '../core/catalog_store_kind';
import { media_entry_details_record_schema } from '../core/media_entry_details_record';
import type { media_entry_details_record } from '../core/media_entry_details_record';
import { media_entry_record_schema } from '../core/media_entry_record';
import type { media_entry_record } from '../core/media_entry_record';
import { parse_stored_values, read_active_stored_records, read_catalog_record } from './catalog_store';

/** Reads the hot record of one media from the active generation; undefined when the catalog has none. */
export function read_media_entry(database: IDBDatabase, media_id: number): Promise<media_entry_record | undefined> {
  return read_catalog_record(database, CATALOG_STORE_KINDS.entries, media_id, media_entry_record_schema);
}

/** Reads the cold details record of one media from the active generation; it becomes readable in the same flip as the entries. */
export function read_media_entry_details(database: IDBDatabase, media_id: number): Promise<media_entry_details_record | undefined> {
  return read_catalog_record(database, CATALOG_STORE_KINDS.details, media_id, media_entry_details_record_schema);
}

export interface active_catalog_records {
  readonly entries: readonly media_entry_record[];
  readonly details: readonly media_entry_details_record[];
}

/** Reads the whole active generation, each store in media id order, for the screens that list the library. */
export async function read_active_catalog_records(database: IDBDatabase): Promise<active_catalog_records> {
  const stored_records = await read_active_stored_records(database);
  return {
    entries: parse_stored_values(stored_records[CATALOG_STORE_KINDS.entries], media_entry_record_schema),
    details: parse_stored_values(stored_records[CATALOG_STORE_KINDS.details], media_entry_details_record_schema),
  };
}
