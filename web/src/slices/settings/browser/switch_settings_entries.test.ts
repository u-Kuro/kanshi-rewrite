import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AUTO_EXPORT_ENTRY } from '../core/auto_export_entry';
import { AUTO_UPDATE_ENTRY } from '../core/auto_update_entry';
import { KNOWN_SETTINGS_ENTRIES } from '../core/known_settings_entries';
import type { settings_entry } from '../core/settings_entry';
import { read_setting, save_setting } from './settings_store';
import { open_settings_fixture, put_raw_setting } from './settings_store_test_support';

const NOT_A_BOOLEAN_STORED_TEXT = 'yes';

interface switch_case {
  readonly entry: settings_entry<boolean>;
  readonly expected_default: boolean;
}

const SWITCH_CASES: readonly switch_case[] = [
  { entry: AUTO_UPDATE_ENTRY, expected_default: true },
  { entry: AUTO_EXPORT_ENTRY, expected_default: false },
];

async function expect_stored_switch(database: IDBDatabase, entry: settings_entry<boolean>, expected_value: boolean): Promise<void> {
  expect(await read_setting(database, entry)).toBe(expected_value);
}

describe.each(SWITCH_CASES)('switch setting $entry.entry_name', ({ entry, expected_default }) => {
  it('is a setting the app owns', () => {
    expect(KNOWN_SETTINGS_ENTRIES).toContain(entry);
    expect(entry.default_value).toBe(expected_default);
  });

  it('reads the default, ignores a stored non-boolean and reads back a saved value', async () => {
    const { database, first_paint_storage } = await open_settings_fixture();
    await expect_stored_switch(database, entry, expected_default);
    await put_raw_setting(database, entry.entry_name, NOT_A_BOOLEAN_STORED_TEXT);
    await expect_stored_switch(database, entry, expected_default);
    await save_setting({ database, entry, new_value: !expected_default, first_paint_storage });
    await expect_stored_switch(database, entry, !expected_default);
  });
});

it('gives the two switch settings different names', () => {
  expect(AUTO_UPDATE_ENTRY.entry_name).not.toBe(AUTO_EXPORT_ENTRY.entry_name);
});
