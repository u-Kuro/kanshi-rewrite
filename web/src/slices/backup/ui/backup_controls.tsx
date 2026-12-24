import type { key_value_storage } from '../../../kernel';
import { createSignal, Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import { restore_backup_snapshot } from '../browser/backup_restore';
import { read_backup_snapshot } from '../browser/backup_snapshot_reader';
import { BACKUP_FAILURE_LABELS, pick_backup_failure_label } from '../core/backup_failure_label_keys';
import { validate_backup_lines } from '../core/backup_import_validation';
import { write_backup_lines } from '../core/backup_lines';
import type { backup_release_identity } from '../core/backup_lines';

export interface backup_controls_props {
  readonly database: IDBDatabase;
  readonly first_paint_storage: key_value_storage;
  readonly release_identity: backup_release_identity;
  /** Hands every line of the backup to wherever the person keeps files; the web adds a download, the phone a folder. */
  readonly save_backup_lines: (backup_lines: Iterable<string>) => Promise<void>;
  /** Lets the person choose a backup file and returns its lines, or undefined when they cancel. */
  readonly pick_backup_lines: () => Promise<AsyncIterable<string> | undefined>;
  /** Called after a restore replaced the stored data, so a screen can read it again. */
  readonly on_restored?: () => void;
}

const NO_FAILURE_TEXT = '';

function resolve_failure_text(failure_label: label_key | undefined): string {
  return failure_label === undefined ? NO_FAILURE_TEXT : resolve_label(failure_label);
}

/** Back Up Data and Restore Backup for Settings (U12). A file is checked completely before anything is written, so a refused file changes nothing; the reason is shown as one label. */
export function BackupControls(props: backup_controls_props) {
  const [failure_label, set_failure_label] = createSignal<label_key | undefined>(undefined);

  async function save_current_data(): Promise<void> {
    set_failure_label(undefined);
    try {
      const current_snapshot = await read_backup_snapshot(props.database);
      await props.save_backup_lines(write_backup_lines(current_snapshot, props.release_identity));
    } catch {
      set_failure_label(BACKUP_FAILURE_LABELS.save_failed);
    }
  }

  async function restore_chosen_file(): Promise<void> {
    set_failure_label(undefined);
    try {
      const chosen_lines = await props.pick_backup_lines();
      if (chosen_lines === undefined) {
        return;
      }
      const checked_backup = await validate_backup_lines(chosen_lines);
      await restore_backup_snapshot(props.database, checked_backup.backup_to_restore, props.first_paint_storage);
      props.on_restored?.();
    } catch (thrown_error) {
      set_failure_label(pick_backup_failure_label(thrown_error));
    }
  }

  return (
    <>
      <LabelledButton
        label="back_up_data"
        on_press={() => {
          void save_current_data();
        }}
      />
      <LabelledButton
        label="restore_backup"
        on_press={() => {
          void restore_chosen_file();
        }}
      />
      <Show when={failure_label() !== undefined}>
        <p role="alert">{resolve_failure_text(failure_label())}</p>
      </Show>
    </>
  );
}
