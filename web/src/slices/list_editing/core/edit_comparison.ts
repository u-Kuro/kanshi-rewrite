import { MEDIA_FIELD_NAMES } from '../../../kernel';
import type { user_list_entry_record } from '../../user_list';
import type { list_entry_change } from './save_list_entry';

export type edited_field_name = Exclude<keyof list_entry_change, 'media_id'>;

/** The newest answer for one entry and every field edited since that entry was last compared. */
export interface confirmed_edit {
  readonly saved_entry: user_list_entry_record;
  readonly field_names: ReadonlySet<edited_field_name>;
}

export interface list_edit_difference {
  readonly media_id: number;
  readonly field_names: readonly edited_field_name[];
}

export function merged_edit(earlier_edit: confirmed_edit | undefined, change: list_entry_change, saved_entry: user_list_entry_record): confirmed_edit {
  const changed_names = Object.keys(change).filter((field_name): field_name is edited_field_name => field_name !== MEDIA_FIELD_NAMES.media_id);
  return { saved_entry, field_names: new Set([...(earlier_edit?.field_names ?? []), ...changed_names]) };
}

/**
 * Splits a checked batch. An entry edited again meanwhile hands its fields to the newer edit, which the next check compares.
 * The answer holds the entries that can be compared now.
 */
export function carry_over_edits(
  checked_edits: ReadonlyMap<number, confirmed_edit>,
  newer_edits: Map<number, confirmed_edit>,
): Map<number, confirmed_edit> {
  const settled_edits = new Map<number, confirmed_edit>();
  for (const [media_id, checked_edit] of checked_edits) {
    const newer_edit = newer_edits.get(media_id);
    if (newer_edit === undefined) {
      settled_edits.set(media_id, checked_edit);
    } else {
      newer_edits.set(media_id, {
        saved_entry: newer_edit.saved_entry,
        field_names: new Set([...checked_edit.field_names, ...newer_edit.field_names]),
      });
    }
  }
  return settled_edits;
}

/** Only edited fields count. An edited entry that is missing from the list differs in all of them. */
export function differences_of(
  settled_edits: ReadonlyMap<number, confirmed_edit>,
  fetched_entries: readonly user_list_entry_record[],
): list_edit_difference[] {
  const fetched_by_media_id = new Map(fetched_entries.map((fetched_entry) => [fetched_entry.media_id, fetched_entry]));
  return [...settled_edits]
    .map(([media_id, settled_edit]) => {
      const fetched_entry = fetched_by_media_id.get(media_id);
      const field_names = [...settled_edit.field_names].filter((field_name) => fetched_entry?.[field_name] !== settled_edit.saved_entry[field_name]);
      return { media_id, field_names };
    })
    .filter((difference) => difference.field_names.length > 0);
}
