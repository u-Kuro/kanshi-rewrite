import { create_entry_refresh_scheduler, create_listener_set, LOG_LEVEL_WARNING } from '../kernel';
import type { entry_refresh_scheduler, listener_set } from '../kernel';
import { is_live_session, read_account_session } from '../slices/account';
import { ENTRY_REFRESH_FETCH_KIND, fetch_entry_refresh, write_entry_refresh } from '../slices/media_list';
import type { refreshed_entries } from '../slices/media_list';
import { ENTRY_REFRESH_LOG_CODE } from './constants';
import type { list_saving_inputs } from './list_saving';

export interface entry_refreshing_inputs extends Pick<list_saving_inputs, 'database' | 'write_log'> {
  readonly account: Pick<list_saving_inputs['account'], 'pipeline' | 'now_milliseconds'>;
  /** A test stands in for the account slice here. */
  readonly read_session?: typeof read_account_session;
}

export interface entry_refreshing {
  /** Screens ask here; the answer is stored before anyone hears of it. */
  readonly scheduler: entry_refresh_scheduler;
  /** Called with what was stored: the list part is empty when the stored list was left alone. */
  readonly watch_refreshed_entries: listener_set<[refreshed_entries]>['watch'];
}

/** The silent refresh of a few entries (D72): no notice and no progress, a failure only reaches the log. */
export function create_entry_refreshing(inputs: entry_refreshing_inputs): entry_refreshing {
  const refreshed_listeners = create_listener_set<[refreshed_entries]>();
  const read_session = inputs.read_session ?? read_account_session;
  async function refresh_entries(media_ids: readonly number[]): Promise<void> {
    const session = await read_session(inputs.database);
    const live_session = is_live_session(session, inputs.account.now_milliseconds()) ? session : null;
    const answer = await fetch_entry_refresh({ pipeline: inputs.account.pipeline, media_ids, access_token: live_session?.access_token ?? null });
    if (answer.fetch_kind === ENTRY_REFRESH_FETCH_KIND.failed) {
      throw new Error(answer.failure_detail);
    }
    const was_list_written = await write_entry_refresh(inputs.database, answer, live_session?.user_name ?? null);
    refreshed_listeners.announce(was_list_written ? answer : { ...answer, list_entries: [], unlisted_media_ids: [] });
  }
  return {
    scheduler: create_entry_refresh_scheduler({
      refresh_entries,
      log_failure: (failure) => {
        inputs.write_log(LOG_LEVEL_WARNING, ENTRY_REFRESH_LOG_CODE, String(failure));
      },
    }),
    watch_refreshed_entries: refreshed_listeners.watch,
  };
}
