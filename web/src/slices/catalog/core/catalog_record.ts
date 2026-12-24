import * as valibot from 'valibot';
import { non_negative_count_schema } from './media_entry_schema_helpers';
import { MINIMUM_MEDIA_ID, NO_ACTIVE_GENERATION } from './catalog_storage_constants';
import { safe_integer_at_least } from '../../../kernel';

export const media_id_schema = safe_integer_at_least(MINIMUM_MEDIA_ID);

export const generation_schema = safe_integer_at_least(NO_ACTIVE_GENERATION);

export const sync_mark_schema = non_negative_count_schema;
/** How initial data carries the sync mark of the build that made it. */
export const sync_mark_record_schema = valibot.strictObject({ latest_updated_at: sync_mark_schema });

/** One catalog record on its way into storage. The value is validated by the importer that owns its shape. */
export interface catalog_batch_record<value> {
  readonly media_id: number;
  readonly value: value;
}

/** A record keyed by its own media id, as write_batch takes it. */
export function as_batch_record<record extends { readonly media_id: number }>(record: record): catalog_batch_record<record> {
  return { media_id: record.media_id, value: record };
}
