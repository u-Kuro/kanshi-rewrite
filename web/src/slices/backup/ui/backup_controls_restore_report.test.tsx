import 'fake-indexeddb/auto';
import { describe, expect, vi } from 'vitest';
import { press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { add_category } from '../../categories';
import { as_utf8_lines } from '../browser/backup_test_support';
import { backup_controls_test } from './backup_controls_test_support';

const saved_backup_lines: string[] = [];
const report_restore = vi.fn();

describe('BackupControls restore report', () => {
  backup_controls_test(
    'reports a restore only after a file was restored',
    {
      on_restored: report_restore,
      save_backup_lines: (backup_lines) => {
        saved_backup_lines.push(...backup_lines);
        return Promise.resolve();
      },
      pick_backup_lines: () => Promise.resolve(as_utf8_lines(saved_backup_lines)),
    },
    async ({ database, container_element }) => {
      press_labelled_button(container_element, 'restore_backup');
      await vi.waitFor(() => {
        expect(container_element.querySelector('[role="alert"]')).not.toBeNull();
      });
      expect(report_restore).not.toHaveBeenCalled();
      await add_category({ database, category_id: 'reported_category', name: 'Reported', hidden_media_ids: [] });
      press_labelled_button(container_element, 'back_up_data');
      await vi.waitFor(() => {
        expect(saved_backup_lines).not.toHaveLength(0);
      });
      press_labelled_button(container_element, 'restore_backup');
      await vi.waitFor(() => {
        expect(report_restore).toHaveBeenCalledOnce();
      });
    },
  );
});
