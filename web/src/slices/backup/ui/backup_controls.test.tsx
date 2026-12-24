import 'fake-indexeddb/auto';
import { expect, vi } from 'vitest';
import { CONTAINER_FAILURE_REASONS, container_format_error, resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { restore_backup_snapshot } from '../browser/backup_restore';
import { read_backup_snapshot } from '../browser/backup_snapshot_reader';
import { as_utf8_lines, SEEDED_SNAPSHOT, TEST_RELEASE_IDENTITY } from '../browser/backup_test_support';
import { BACKUP_FAILURE_LABELS } from '../core/backup_failure_label_keys';
import { validate_backup_lines } from '../core/backup_import_validation';
import { write_backup_lines } from '../core/backup_lines';
import type { backup_snapshot } from '../core/backup_snapshot';
import type { backup_controls_props } from './backup_controls';
import { backup_controls_test } from './backup_controls_test_support';
import type { backup_controls_fixture } from './backup_controls_test_support';

const ALERT_SELECTOR = '[role="alert"]';

type file_picker = backup_controls_props['pick_backup_lines'];

function write_file_lines(snapshot_in_file: backup_snapshot): string[] {
  return [...write_backup_lines(snapshot_in_file, TEST_RELEASE_IDENTITY)];
}

function pick_file_with_lines(file_lines: Iterable<string>): file_picker {
  return () => Promise.resolve(as_utf8_lines(file_lines));
}

async function seed_stored_data({ database, first_paint_storage }: backup_controls_fixture): Promise<void> {
  await restore_backup_snapshot(database, SEEDED_SNAPSHOT, first_paint_storage);
}

async function press_restore_over_stored_data(fixture: backup_controls_fixture): Promise<void> {
  await seed_stored_data(fixture);
  press_labelled_button(fixture.container_element, 'restore_backup');
}

async function expect_seeded_data_stored(database: IDBDatabase): Promise<void> {
  expect(await read_backup_snapshot(database)).toEqual(SEEDED_SNAPSHOT);
}

async function expect_alert_label(container_element: HTMLElement, expected_label: label_key): Promise<void> {
  await vi.waitFor(() => {
    expect(container_element.querySelector(ALERT_SELECTOR)?.textContent).toBe(resolve_label(expected_label));
  });
}

interface failure_case {
  readonly case_title: string;
  readonly pick_backup_lines: file_picker;
  readonly expected_label: label_key;
}

const FAILURE_CASES: readonly failure_case[] = [
  {
    case_title: 'a backup without any category',
    pick_backup_lines: pick_file_with_lines(write_file_lines({ ...SEEDED_SNAPSHOT, categories: [] })),
    expected_label: BACKUP_FAILURE_LABELS.too_few_categories,
  },
  {
    case_title: 'a file the reader found corrupt',
    pick_backup_lines: () => Promise.reject(new container_format_error(CONTAINER_FAILURE_REASONS.corrupt_gzip, 'corrupt file written for the test')),
    expected_label: BACKUP_FAILURE_LABELS.damaged,
  },
];

const chosen_no_file = vi.fn(() => Promise.resolve(undefined));

backup_controls_test('Back Up Data hands the saver every line of the stored data', {}, async (fixture) => {
  await seed_stored_data(fixture);
  press_labelled_button(fixture.container_element, 'back_up_data');
  await vi.waitFor(async () => {
    expect(fixture.saved_lines).not.toEqual([]);
    const written_back = await validate_backup_lines(as_utf8_lines(fixture.saved_lines));
    expect(written_back.backup_to_restore).toEqual(SEEDED_SNAPSHOT);
  });
});

backup_controls_test('Restore Backup puts the data of a good file into the app', { pick_backup_lines: pick_file_with_lines(write_file_lines(SEEDED_SNAPSHOT)) }, async ({ database, container_element }) => {
  press_labelled_button(container_element, 'restore_backup');
  await vi.waitFor(() => expect_seeded_data_stored(database));
  expect(container_element.querySelector(ALERT_SELECTOR)).toBeNull();
});

backup_controls_test('Cancelling the file choice changes nothing and shows no failure', { pick_backup_lines: chosen_no_file }, async (fixture) => {
  await press_restore_over_stored_data(fixture);
  await vi.waitFor(() => {
    expect(chosen_no_file).toHaveBeenCalledOnce();
  });
  await expect_seeded_data_stored(fixture.database);
  expect(fixture.container_element.querySelector(ALERT_SELECTOR)).toBeNull();
});

for (const { case_title, pick_backup_lines, expected_label } of FAILURE_CASES) {
  backup_controls_test(`Restore Backup shows why it refused ${case_title} and changes nothing`, { pick_backup_lines }, async (fixture) => {
    await press_restore_over_stored_data(fixture);
    await expect_alert_label(fixture.container_element, expected_label);
    await expect_seeded_data_stored(fixture.database);
  });
}

backup_controls_test('Back Up Data shows a failure when the saver fails', { save_backup_lines: () => Promise.reject(new Error('disk full written for the test')) }, async (fixture) => {
  press_labelled_button(fixture.container_element, 'back_up_data');
  await expect_alert_label(fixture.container_element, BACKUP_FAILURE_LABELS.save_failed);
});
