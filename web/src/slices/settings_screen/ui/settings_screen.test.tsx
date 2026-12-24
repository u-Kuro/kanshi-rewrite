import type { key_value_storage } from '../../../kernel';
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import * as valibot from 'valibot';
import { release_label_schema, release_number_schema, request_result } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { find_labelled_button, mount_view, press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import type { backup_controls_props } from '../../backup/ui';
import { create_categories_stores } from '../../categories';
import {
  AUTO_UPDATE_ENTRY,
  COLOR_SCHEME_ENTRY,
  COLOR_SCHEME_VALUES,
  create_settings_stores,
  read_setting,
  save_setting,
} from '../../settings';
import { SettingsScreen } from './settings_screen';

const { RESTORE_STUB_TEXT } = vi.hoisted(() => ({ RESTORE_STUB_TEXT: 'restore stub' }));

// Back Up Data and Restore Backup are tested in the backup slice. This stub stands for them and reports a restore.
vi.mock('../../backup/ui', () => ({
  BackupControls: (props: backup_controls_props) => {
    const stub_button = document.createElement('button');
    stub_button.textContent = RESTORE_STUB_TEXT;
    stub_button.addEventListener('click', () => props.on_restored?.());
    return stub_button;
  },
}));

const UNUSED_FIRST_PAINT_STORAGE: key_value_storage = { read_text: () => null, write_text: () => undefined };

function open_screen_database(): Promise<IDBDatabase> {
  const open_request = indexedDB.open(crypto.randomUUID());
  open_request.onupgradeneeded = () => {
    create_settings_stores(open_request.result);
    create_categories_stores(open_request.result);
  };
  return request_result(open_request);
}

function find_restore_stub(container_element: HTMLElement): HTMLButtonElement | undefined {
  return Array.from(container_element.querySelectorAll('button')).find((candidate_button) => candidate_button.textContent === RESTORE_STUB_TEXT);
}

async function mount_settings_screen() {
  const database = await open_screen_database();
  const first_paint_storage = UNUSED_FIRST_PAINT_STORAGE;
  await save_setting({ database, first_paint_storage, entry: COLOR_SCHEME_ENTRY, new_value: COLOR_SCHEME_VALUES.dark });
  await save_setting({ database, first_paint_storage, entry: AUTO_UPDATE_ENTRY, new_value: false });
  const view = mount_view(() => (
    <SettingsScreen
      database={database}
      first_paint_storage={first_paint_storage}
      release_identity={{
        release_label: valibot.parse(release_label_schema, '2026.12.21.00.00'),
        written_by_release_number: valibot.parse(release_number_schema, 202612210000),
      }}
      save_backup_lines={() => Promise.resolve()}
      pick_backup_lines={() => Promise.resolve(undefined)}
    />
  ));
  return { database, ...view };
}

function expect_pressed(container_element: HTMLElement, button_label: label_key, is_pressed: boolean): Promise<void> {
  return vi.waitFor(() => {
    expect(find_labelled_button(container_element, button_label).getAttribute('aria-pressed')).toBe(String(is_pressed));
  });
}

describe('SettingsScreen', () => {
  it('shows the stored choices and offers backup and Unhide Everything', async () => {
    const { container_element, dispose } = await mount_settings_screen();
    await expect_pressed(container_element, 'color_scheme_dark', true);
    await expect_pressed(container_element, 'color_scheme_system', false);
    await expect_pressed(container_element, 'auto_update_setting', false);
    expect(find_restore_stub(container_element)).toBeDefined();
    expect(find_labelled_button(container_element, 'unhide_everything')).toBeDefined();
    dispose();
  });

  it('saves a chosen color scheme and the auto update switch', async () => {
    const { database, container_element, dispose } = await mount_settings_screen();
    await expect_pressed(container_element, 'color_scheme_dark', true);
    press_labelled_button(container_element, 'color_scheme_light');
    await expect_pressed(container_element, 'color_scheme_light', true);
    expect(document.documentElement.getAttribute('data-color_scheme')).toBe(COLOR_SCHEME_VALUES.light);
    press_labelled_button(container_element, 'auto_update_setting');
    await expect_pressed(container_element, 'auto_update_setting', true);
    expect(await read_setting(database, COLOR_SCHEME_ENTRY)).toBe(COLOR_SCHEME_VALUES.light);
    expect(await read_setting(database, AUTO_UPDATE_ENTRY)).toBe(true);
    dispose();
  });

  it('reads the choices again after a restore', async () => {
    const { database, container_element, dispose } = await mount_settings_screen();
    await expect_pressed(container_element, 'color_scheme_dark', true);
    await save_setting({ database, first_paint_storage: UNUSED_FIRST_PAINT_STORAGE, entry: AUTO_UPDATE_ENTRY, new_value: true });
    find_restore_stub(container_element)?.click();
    await expect_pressed(container_element, 'auto_update_setting', true);
    dispose();
  });
});
