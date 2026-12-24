import * as valibot from 'valibot';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { sync_mark_record_schema } from '../core/catalog_record';
import { INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import type { catalog_watermark } from '../core/media_update_fetch';
import { catalog_validation_error, open_checked_initial_data } from './catalog_validate_file';

/** The record texts of one catalog file, by media id. */
export interface catalog_records {
  readonly entry_texts: Map<number, string>;
  readonly details_texts: Map<number, string>;
}

export function create_catalog_records(): catalog_records {
  return { entry_texts: new Map(), details_texts: new Map() };
}

const media_keyed_schema = valibot.object({ [MEDIA_FIELD_NAMES.media_id]: valibot.number() });

/** An earlier build, ready to be brought up to date. */
export async function read_previous_catalog(file_path: string) {
  const { manifest, checked_records } = await open_checked_initial_data(file_path);
  const records = create_catalog_records();
  const texts_by_kind = new Map<string, Map<number, string>>([
    [INITIAL_DATA_RECORD_KINDS.media_entry, records.entry_texts],
    [INITIAL_DATA_RECORD_KINDS.media_entry_details, records.details_texts],
  ]);
  let latest_updated_at: number | undefined;
  let highest_media_id = 0;
  for await (const { record_kind, record, checked_record } of checked_records) {
    const record_texts = texts_by_kind.get(record_kind);
    if (record_texts === undefined) {
      ({ latest_updated_at } = valibot.parse(sync_mark_record_schema, checked_record));
    } else {
      const { media_id } = valibot.parse(media_keyed_schema, checked_record);
      record_texts.set(media_id, JSON.stringify(record));
      highest_media_id = Math.max(highest_media_id, media_id);
    }
  }
  if (latest_updated_at === undefined || highest_media_id === 0) {
    throw new catalog_validation_error(`${file_path} has no sync mark or no media`);
  }
  const watermark: catalog_watermark = { highest_media_id, latest_updated_at };
  return { manifest, records, watermark };
}
