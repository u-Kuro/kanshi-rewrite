import { run_transaction, TRANSACTION_MODES } from '../../../kernel';
import { ALGORITHM_FILTER_STORE_NAME, read_algorithm_filter_records_in_transaction } from '../../algorithm_filter';
import { CATEGORY_RECORDS_STORE_NAME, read_category_records_in_transaction } from '../../categories';
import { CUSTOM_DISLIKES_STORE_NAME, read_custom_dislike_records_in_transaction } from '../../custom_dislikes';
import { read_settings_entries_in_transaction, SETTINGS_ENTRIES_STORE_NAME } from '../../settings';
import type { backup_snapshot } from '../core/backup_snapshot';

/** The four stores a backup covers, one per slice that owns user data. Export reads them and import replaces them, each inside one transaction. */
export const BACKUP_STORE_NAMES: readonly string[] = [
  CATEGORY_RECORDS_STORE_NAME,
  CUSTOM_DISLIKES_STORE_NAME,
  ALGORITHM_FILTER_STORE_NAME,
  SETTINGS_ENTRIES_STORE_NAME,
];

/** One read transaction over all four stores, so the backup is one consistent moment. All four reads start before the first await, which keeps the transaction active. */
export function read_backup_snapshot(snapshot_database: IDBDatabase): Promise<backup_snapshot> {
  return run_transaction({
    database: snapshot_database,
    store_names: BACKUP_STORE_NAMES,
    mode: TRANSACTION_MODES.read,
    work: async (snapshot_transaction) => {
      const [categories, custom_dislikes, feature_selections, settings] = await Promise.all([
        read_category_records_in_transaction(snapshot_transaction),
        read_custom_dislike_records_in_transaction(snapshot_transaction),
        read_algorithm_filter_records_in_transaction(snapshot_transaction),
        read_settings_entries_in_transaction(snapshot_transaction),
      ]);
      return { categories, custom_dislikes, feature_selections, settings };
    },
  });
}
