import * as valibot from 'valibot';
import { KNOWN_SETTINGS_ENTRIES } from './known_settings_entries';

const UNUSABLE_ENTRY_MESSAGE = 'The settings entry is not one the app owns, or its value is not valid for it';
const DUPLICATE_ENTRY_NAME_MESSAGE = 'Settings entry names must be unique within one set of settings';

function is_owned_entry_with_valid_value(entry_name: string, entry_value: unknown): boolean {
  return KNOWN_SETTINGS_ENTRIES.some(
    (known_entry) => known_entry.entry_name === entry_name && valibot.safeParse(known_entry.value_schema, entry_value).success,
  );
}

/** One stored setting as a backup holds it: the entry name and its value, which must pass the schema of that entry. */
export const settings_stored_entry_schema = valibot.pipe(
  valibot.strictObject({ entry_name: valibot.string(), value: valibot.unknown() }),
  valibot.check((candidate_entry) => is_owned_entry_with_valid_value(candidate_entry.entry_name, candidate_entry.value), UNUSABLE_ENTRY_MESSAGE),
);

/** The whole stored set, as a backup holds it. The names are keys outside the values, so a repeated name would silently overwrite another entry. */
export const settings_stored_entries_schema = valibot.pipe(
  valibot.array(settings_stored_entry_schema),
  valibot.check(
    (candidate_entries) => new Set(candidate_entries.map((candidate_entry) => candidate_entry.entry_name)).size === candidate_entries.length,
    DUPLICATE_ENTRY_NAME_MESSAGE,
  ),
);

export type settings_stored_entry = valibot.InferOutput<typeof settings_stored_entry_schema>;
