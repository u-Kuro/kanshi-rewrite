import * as valibot from 'valibot';

/** The two Storage methods a small record needs, so localStorage fits and tests can pass a memory object. */
export interface key_value_storage {
  readonly read_text: (key: string) => string | null;
  readonly write_text: (key: string, stored_text: string) => void;
}

/** Returns undefined when the record is missing, unreadable or fails its schema, which includes an unknown format version. */
export function read_versioned_record<stored_record>(
  record_storage: key_value_storage,
  storage_key: string,
  record_schema: valibot.GenericSchema<unknown, stored_record>,
): stored_record | undefined {
  try {
    const stored_text = record_storage.read_text(storage_key);
    if (stored_text === null) {
      return undefined;
    }
    const checked_record = valibot.safeParse(record_schema, JSON.parse(stored_text));
    return checked_record.success ? checked_record.output : undefined;
  } catch {
    return undefined;
  }
}

/** Best effort: false when the storage refuses the write (quota, private mode). */
export function write_versioned_record(
  record_storage: key_value_storage,
  storage_key: string,
  record_to_store: object,
): boolean {
  try {
    record_storage.write_text(storage_key, JSON.stringify(record_to_store));
    return true;
  } catch {
    return false;
  }
}

/** Fits a DOM Storage such as localStorage to the two methods a small record needs. */
export function create_browser_key_value_storage(browser_storage: Storage): key_value_storage {
  return {
    read_text: (key) => browser_storage.getItem(key),
    write_text: (key, stored_text) => {
      browser_storage.setItem(key, stored_text);
    },
  };
}
