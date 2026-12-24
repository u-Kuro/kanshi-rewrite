import { AIRING_FETCH_KIND } from '../core/airing_fetch_constants';
import { fetch_airing_schedules } from '../core/airing_schedule_fetch';
import type { airing_fetch_options, airing_fetch_result, airing_scope } from '../core/airing_schedule_fetch';
import { replace_airing_rows } from './airing_store';

export interface airing_refresh_options extends airing_fetch_options {
  readonly database: IDBDatabase;
  readonly now_ms: () => number;
}

/** Fetches the scope and stores it. A failed fetch leaves every stored row as it was. */
export async function refresh_airing_schedules(options: airing_refresh_options, scope: airing_scope = {}): Promise<airing_fetch_result> {
  const result = await fetch_airing_schedules(options, scope);
  if (result.fetch_kind === AIRING_FETCH_KIND.completed) {
    options.signal?.throwIfAborted();
    await replace_airing_rows(options.database, { schedule_records: result.schedule_records, scope, fetched_at_ms: options.now_ms() });
  }
  return result;
}
