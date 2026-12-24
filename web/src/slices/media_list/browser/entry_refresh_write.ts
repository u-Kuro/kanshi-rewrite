import { run_transaction, TRANSACTION_MODES } from '../../../kernel';
import { CATALOG_ENTRY_PATCH_STORE_NAMES, patch_catalog_entries_in } from '../../catalog';
import { apply_user_list_changes_in, USER_LIST_STORE_NAMES } from '../../user_list';
import type { refreshed_entries } from '../core/entry_refresh_fetch';

const ENTRY_REFRESH_STORE_NAMES: readonly string[] = [...CATALOG_ENTRY_PATCH_STORE_NAMES, ...USER_LIST_STORE_NAMES];

/**
 * Writes one refresh answer in one transaction, so the catalog and the list never disagree about it (D72 rule 8).
 * The list part is written only over the signed-in user's own stored list; a null user name leaves the list alone.
 * Resolves to whether the list part was written.
 */
export function write_entry_refresh(database: IDBDatabase, refreshed: refreshed_entries, signed_in_username: string | null): Promise<boolean> {
  return run_transaction({
    store_names: ENTRY_REFRESH_STORE_NAMES,
    mode: TRANSACTION_MODES.write,
    database,
    work: async (transaction) => {
      await patch_catalog_entries_in(transaction, refreshed.patches);
      return (
        signed_in_username !== null &&
        apply_user_list_changes_in(transaction, {
          expected_username: signed_in_username,
          entries: refreshed.list_entries,
          removed_media_ids: refreshed.unlisted_media_ids,
        })
      );
    },
  });
}
