import { UPDATE_LOCK_NAME } from '../core/update_run_constants';
import type { update_run_options } from '../core/update_run';

const IF_AVAILABLE_OPTION_NAME = 'ifAvailable';

/** The one call of the Web Locks API that the runner uses. */
export interface lock_manager {
  readonly request: <work_result>(
    lockName: string,
    lockOptions: { readonly [IF_AVAILABLE_OPTION_NAME]: boolean },
    onLock: (lock: unknown) => Promise<work_result>,
  ) => Promise<work_result>;
}

/** Does not queue: while another run holds the lock the work is skipped and the result is undefined. */
export function create_update_lock_runner(locks: lock_manager = navigator.locks): update_run_options['run_exclusively'] {
  return (work) =>
    locks.request(UPDATE_LOCK_NAME, { [IF_AVAILABLE_OPTION_NAME]: true }, async (lock) => (lock === null ? undefined : work()));
}
