import { USER_LIST_FETCH_KIND } from '../core/user_list_chunk_fetch_constants';
import { fetch_user_list } from '../core/user_list_chunk_fetch';
import type { user_list_fetch_options, user_list_fetch_result } from '../core/user_list_chunk_fetch';
import { replace_user_list } from './user_list_store';

/**
 * Reads the whole list from AniList and, only when it was read completely, replaces the stored list and its state in one write transaction.
 * A failed read writes nothing, so the stored list stays as it was and the failed result is handed back. A rejected store write rejects this call
 * and, because the store replaces the list in one transaction, leaves the old list untouched.
 */
export async function refresh_user_list(database: IDBDatabase, options: user_list_fetch_options): Promise<user_list_fetch_result> {
  const fetch_result = await fetch_user_list(options);
  if (fetch_result.fetch_kind === USER_LIST_FETCH_KIND.failed) {
    return fetch_result;
  }
  options.signal?.throwIfAborted();
  await replace_user_list(database, { username: options.user_name, user_updated_at: fetch_result.user_updated_at }, fetch_result.entries);
  return fetch_result;
}
