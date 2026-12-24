import { create_memory_key_value_storage, create_refusing_key_value_storage } from '../../../kernel/storage/storage_test_support';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { COLOR_SCHEME_ENTRY, COLOR_SCHEME_VALUES } from '../core/color_scheme_entry';
import { read_first_paint_cache, write_first_paint_cache } from '../core/first_paint_cache';
import { FIRST_PAINT_FORMAT_VERSION, FIRST_PAINT_STORAGE_KEY } from '../core/settings_storage_constants';
import { drop_unknown_settings, restore_first_paint_cache } from './settings_store';
import {
  expect_cached_color_scheme,
  open_settings_fixture,
  open_test_settings_database,
  put_raw_color_scheme,
  put_raw_setting,
  read_color_scheme,
  read_stored_entry_names,
  save_test_color_scheme,
} from './settings_store_test_support';

const SCHEMA_FAILING_STORED_TEXT = 'purple';
const UNKNOWN_FIRST_PAINT_FORMAT_VERSION = 99;
const LEGACY_ENTRY_NAME = 'legacy_grid_full_view';
const IGNORED_CACHE_TEXTS: readonly string[] = [
  'not json at all',
  JSON.stringify({ format_version: UNKNOWN_FIRST_PAINT_FORMAT_VERSION, color_scheme: COLOR_SCHEME_VALUES.dark }),
  JSON.stringify({ format_version: FIRST_PAINT_FORMAT_VERSION, color_scheme: SCHEMA_FAILING_STORED_TEXT }),
];

describe('settings storage', () => {
  it('reads the default when nothing valid is stored', async () => {
    const fixture = await open_settings_fixture();
    expect(await read_color_scheme(fixture)).toBe(COLOR_SCHEME_ENTRY.default_value);
    await put_raw_color_scheme(fixture.database, SCHEMA_FAILING_STORED_TEXT);
    await expect(read_color_scheme(fixture)).resolves.toBe(COLOR_SCHEME_ENTRY.default_value);
  });

  it('saves to IndexedDB and then refreshes the first paint cache', async () => {
    const fixture = await open_settings_fixture();
    await save_test_color_scheme(fixture, COLOR_SCHEME_VALUES.dark);
    expect(await read_color_scheme(fixture)).toBe(COLOR_SCHEME_VALUES.dark);
    expect_cached_color_scheme(fixture, COLOR_SCHEME_VALUES.dark);
  });

  it('leaves the cache untouched when the commit fails', async () => {
    const fixture = await open_settings_fixture();
    fixture.database.close();
    write_first_paint_cache(fixture.first_paint_storage, COLOR_SCHEME_VALUES.light);
    await expect(save_test_color_scheme(fixture, COLOR_SCHEME_VALUES.dark)).rejects.toThrow();
    expect_cached_color_scheme(fixture, COLOR_SCHEME_VALUES.light);
  });

  it('keeps the committed value when the cache write is refused', async () => {
    const refusing_fixture = await open_settings_fixture(create_refusing_key_value_storage());
    await save_test_color_scheme(refusing_fixture, COLOR_SCHEME_VALUES.light);
    expect(await read_color_scheme(refusing_fixture)).toBe(COLOR_SCHEME_VALUES.light);
    expect(write_first_paint_cache(refusing_fixture.first_paint_storage, COLOR_SCHEME_VALUES.dark)).toBe(false);
  });

  it('ignores a cache that is missing', () => {
    expect(read_first_paint_cache(create_memory_key_value_storage())).toBeUndefined();
  });

  it.each(IGNORED_CACHE_TEXTS)('ignores the cache text %s', (ignored_text) => {
    const first_paint_storage = create_memory_key_value_storage();
    first_paint_storage.write_text(FIRST_PAINT_STORAGE_KEY, ignored_text);
    expect(read_first_paint_cache(first_paint_storage)).toBeUndefined();
  });

  it('overwrites a stale cache from IndexedDB at startup', async () => {
    const fixture = await open_settings_fixture();
    write_first_paint_cache(fixture.first_paint_storage, COLOR_SCHEME_VALUES.dark);
    await put_raw_color_scheme(fixture.database, COLOR_SCHEME_VALUES.system);
    await restore_first_paint_cache(fixture.database, fixture.first_paint_storage);
    expect_cached_color_scheme(fixture, COLOR_SCHEME_VALUES.system);
  });

  it('drops unknown stored keys and keeps the known ones', async () => {
    const database = await open_test_settings_database();
    await put_raw_color_scheme(database, COLOR_SCHEME_VALUES.dark);
    await put_raw_setting(database, LEGACY_ENTRY_NAME, true);
    const dropped_names = await drop_unknown_settings(database, new Set([COLOR_SCHEME_ENTRY.entry_name]));
    expect(dropped_names).toEqual([LEGACY_ENTRY_NAME]);
    expect(await read_stored_entry_names(database)).toEqual([COLOR_SCHEME_ENTRY.entry_name]);
  });
});
