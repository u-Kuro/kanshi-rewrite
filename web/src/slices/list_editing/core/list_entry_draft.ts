import * as valibot from 'valibot';
import { user_list_entry_record_schema, type user_list_entry_record } from '../../user_list';
import type { list_entry_change } from './save_list_entry';

/** What the drawer holds while the user edits. Number fields keep the typed text; an empty text leaves the field as it is. */
export interface list_entry_draft {
  readonly list_status: user_list_entry_record['list_status'] | null;
  readonly score_text: string;
  readonly progress_text: string;
  readonly volumes_text: string;
}

export interface list_entry_draft_reading {
  /** Null when nothing differs from the stored entry or a text is not an allowed number: there is nothing to save. */
  readonly change: list_entry_change | null;
  readonly is_invalid: boolean;
}

interface number_text_reading {
  readonly changed_value: number | undefined;
  readonly is_invalid: boolean;
}

type changed_field_set = { -readonly [field_name in keyof list_entry_change]?: list_entry_change[field_name] };

export function list_entry_draft_of(stored_entry: user_list_entry_record | null): list_entry_draft {
  if (stored_entry === null) {
    return { list_status: null, score_text: '', progress_text: '', volumes_text: '' };
  }
  return {
    list_status: stored_entry.list_status,
    score_text: String(stored_entry.score),
    progress_text: String(stored_entry.progress),
    volumes_text: String(stored_entry.progress_volumes),
  };
}

function read_number_text(typed_text: string, stored_value: number | undefined, value_schema: valibot.GenericSchema<number>): number_text_reading {
  if (typed_text.trim() === '') {
    return { changed_value: undefined, is_invalid: false };
  }
  const value_parsing = valibot.safeParse(value_schema, Number(typed_text));
  if (!value_parsing.success) {
    return { changed_value: undefined, is_invalid: true };
  }
  return { changed_value: value_parsing.output === stored_value ? undefined : value_parsing.output, is_invalid: false };
}

/** Only the fields that differ from the stored entry are sent. The limits are those of the stored record. */
export function read_list_entry_draft(
  media_id: number,
  stored_entry: user_list_entry_record | null,
  draft: list_entry_draft,
): list_entry_draft_reading {
  const field_schemas = user_list_entry_record_schema.entries;
  const compared_entry: Partial<user_list_entry_record> = stored_entry ?? {};
  const score_reading = read_number_text(draft.score_text, compared_entry.score, field_schemas.score);
  const progress_reading = read_number_text(draft.progress_text, compared_entry.progress, field_schemas.progress);
  const volumes_reading = read_number_text(draft.volumes_text, compared_entry.progress_volumes, field_schemas.progress_volumes);
  const is_invalid = [score_reading, progress_reading, volumes_reading].some((number_reading) => number_reading.is_invalid);
  const changed_fields: changed_field_set = {};
  if (draft.list_status !== null && draft.list_status !== compared_entry.list_status) {
    changed_fields.list_status = draft.list_status;
  }
  if (score_reading.changed_value !== undefined) {
    changed_fields.score = score_reading.changed_value;
  }
  if (progress_reading.changed_value !== undefined) {
    changed_fields.progress = progress_reading.changed_value;
  }
  if (volumes_reading.changed_value !== undefined) {
    changed_fields.progress_volumes = volumes_reading.changed_value;
  }
  const has_nothing_to_save = is_invalid || Object.keys(changed_fields).length === 0;
  return { change: has_nothing_to_save ? null : { ...changed_fields, media_id }, is_invalid };
}
