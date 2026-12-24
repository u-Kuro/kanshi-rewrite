import type { key_value_storage } from '../../../kernel';
import { run_transaction, TRANSACTION_MODES } from '../../../kernel';
import { replace_algorithm_filter_records_in_transaction } from '../../algorithm_filter';
import { replace_category_records_in_transaction } from '../../categories';
import { replace_custom_dislike_records_in_transaction } from '../../custom_dislikes';
import { replace_settings_entries_in_transaction, restore_first_paint_cache } from '../../settings';
import type { backup_snapshot } from '../core/backup_snapshot';
import { BACKUP_STORE_NAMES } from './backup_snapshot_reader';

/** Import pass 2: replaces all four sets in ONE write transaction, so a set that its owning slice refuses aborts everything and nothing changes. Only after the commit is the first paint cache refreshed, because the replace functions never touch it. */
export async function restore_backup_snapshot(
  app_database: IDBDatabase,
  backup_to_restore: backup_snapshot,
  first_paint_storage: key_value_storage,
): Promise<void> {
  await run_transaction({
    database: app_database,
    store_names: BACKUP_STORE_NAMES,
    mode: TRANSACTION_MODES.write,
    work: async (restore_transaction) => {
      await Promise.all([
        replace_category_records_in_transaction(restore_transaction, backup_to_restore.categories),
        replace_custom_dislike_records_in_transaction(restore_transaction, backup_to_restore.custom_dislikes),
        replace_algorithm_filter_records_in_transaction(restore_transaction, backup_to_restore.feature_selections),
        replace_settings_entries_in_transaction(restore_transaction, backup_to_restore.settings),
      ]);
    },
  });
  await restore_first_paint_cache(app_database, first_paint_storage);
}
