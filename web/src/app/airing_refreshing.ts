import { LOG_LEVEL_WARNING, MILLISECONDS_PER_SECOND } from '../kernel';
import { AIRING_FETCH_KIND, AIRING_WINDOW_AHEAD_SECONDS, is_airing_window_stale, read_airing_rows, refresh_airing_schedules } from '../slices/airing';
import { AIRING_REFRESH_LOG_CODE } from './constants';
import type { entry_refreshing_inputs } from './entry_refreshing';

/** Resolves true when new rows were stored; never rejects. */
export type refresh_airing_window = () => Promise<boolean>;

/** The window refresh of the released and schedules views (D20): no notice, a failure only reaches the log. */
export function create_airing_refreshing({ database, account, write_log }: Pick<entry_refreshing_inputs, 'database' | 'account' | 'write_log'>): refresh_airing_window {
  let running_refresh: Promise<boolean> | null = null;
  const log_warning = (detail: string): void => {
    write_log(LOG_LEVEL_WARNING, AIRING_REFRESH_LOG_CODE, detail);
  };

  async function refresh_stale_window(): Promise<boolean> {
    const now_ms = account.now_milliseconds();
    if (!is_airing_window_stale(await read_airing_rows(database), now_ms)) {
      return false;
    }
    const result = await refresh_airing_schedules(
      { database, pipeline: account.pipeline, now_ms: account.now_milliseconds, log_error_messages: (error_messages) => { log_warning(error_messages.join()); } },
      { airing_before_seconds: Math.floor(now_ms / MILLISECONDS_PER_SECOND) + AIRING_WINDOW_AHEAD_SECONDS },
    );
    if (result.fetch_kind === AIRING_FETCH_KIND.failed) {
      log_warning(`${result.failure_kind}: ${result.failure_detail}`);
      return false;
    }
    return true;
  }

  return () => {
    running_refresh ??= refresh_stale_window()
      .catch((failure: unknown) => {
        log_warning(String(failure));
        return false;
      })
      .finally(() => {
        running_refresh = null;
      });
    return running_refresh;
  };
}
