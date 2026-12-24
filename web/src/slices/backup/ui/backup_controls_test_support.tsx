import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import type { key_value_storage } from '../../../kernel';
import { it } from 'vitest';
import { mount_view } from '../../../kernel/view/mounted_view_test_support';
import { open_backup_test_database, TEST_RELEASE_IDENTITY } from '../browser/backup_test_support';
import { BackupControls } from './backup_controls';
import type { backup_controls_props } from './backup_controls';

export interface backup_controls_fixture {
  readonly database: IDBDatabase;
  readonly first_paint_storage: key_value_storage;
  readonly container_element: HTMLElement;
  /** Every line the default saver received. */
  readonly saved_lines: string[];
}

export interface backup_controls_options {
  readonly pick_backup_lines?: backup_controls_props['pick_backup_lines'];
  readonly save_backup_lines?: backup_controls_props['save_backup_lines'];
  readonly on_restored?: () => void;
}

const NOTHING_PICKED: backup_controls_props['pick_backup_lines'] = () => Promise.resolve(undefined);

function create_recording_saver(saved_lines: string[]): backup_controls_props['save_backup_lines'] {
  return (backup_lines) => {
    saved_lines.push(...backup_lines);
    return Promise.resolve();
  };
}

/** One test that renders the backup controls over an empty test database. Without options the saver records its lines and the person cancels the file choice. */
export function backup_controls_test(test_title: string, options: backup_controls_options, body: (fixture: backup_controls_fixture) => Promise<void>): void {
  it(test_title, async () => {
    const database = await open_backup_test_database();
    const first_paint_storage = create_memory_key_value_storage();
    const saved_lines: string[] = [];
    const { container_element, dispose } = mount_view(() => (
      <BackupControls
        database={database}
        first_paint_storage={first_paint_storage}
        release_identity={TEST_RELEASE_IDENTITY}
        save_backup_lines={options.save_backup_lines ?? create_recording_saver(saved_lines)}
        pick_backup_lines={options.pick_backup_lines ?? NOTHING_PICKED}
        on_restored={() => options.on_restored?.()}
      />
    ));
    try {
      await body({ database, first_paint_storage, container_element, saved_lines });
    } finally {
      dispose();
    }
  });
}
