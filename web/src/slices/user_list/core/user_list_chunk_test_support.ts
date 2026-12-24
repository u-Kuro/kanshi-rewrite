import { RAW_LIST_ENTRY_FIELD, RAW_USER_LIST_FIELD } from './user_list_chunk_adapter_constants';
import type { user_list_entry_record } from './user_list_record';

type raw_object = Readonly<Record<string, unknown>>;

/** The raw AniList entry that holds one record, in the shape of the user list query. */
export function raw_entry_of(entry_record: user_list_entry_record): raw_object {
  return {
    [RAW_LIST_ENTRY_FIELD.media]: { [RAW_LIST_ENTRY_FIELD.media_id]: entry_record.media_id },
    [RAW_LIST_ENTRY_FIELD.progress]: entry_record.progress,
    [RAW_LIST_ENTRY_FIELD.progress_volumes]: entry_record.progress_volumes,
    [RAW_LIST_ENTRY_FIELD.score]: entry_record.score,
    [RAW_LIST_ENTRY_FIELD.status]: entry_record.list_status,
  };
}

export function raw_list_of(is_custom_list: unknown, raw_entries: unknown): raw_object {
  return { [RAW_USER_LIST_FIELD.is_custom_list]: is_custom_list, [RAW_USER_LIST_FIELD.entries]: raw_entries };
}

/** A status list (no custom list flag) that holds one raw entry per record. */
export function raw_status_list_of(...entry_records: readonly user_list_entry_record[]): raw_object {
  return raw_list_of(false, entry_records.map(raw_entry_of));
}

export function raw_chunk_with_user_of(has_next_chunk: unknown, raw_lists: unknown, raw_user: unknown): raw_object {
  return {
    [RAW_USER_LIST_FIELD.collection]: {
      [RAW_USER_LIST_FIELD.has_next_chunk]: has_next_chunk,
      [RAW_USER_LIST_FIELD.lists]: raw_lists,
      [RAW_USER_LIST_FIELD.user]: raw_user,
    },
  };
}

export function raw_chunk_of(has_next_chunk: unknown, raw_lists: unknown, user_updated_at: unknown): raw_object {
  return raw_chunk_with_user_of(has_next_chunk, raw_lists, { [RAW_USER_LIST_FIELD.updated_at]: user_updated_at });
}
