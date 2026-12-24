export const ABORT_EVENT_NAME = 'abort';

/**
 * Settles with the work, or rejects with the signal's reason as soon as the signal aborts. The work is left to finish on
 * its own, so this is only for waits that save nothing.
 */
export function wait_unless_aborted<work_result>(work: Promise<work_result>, signal: AbortSignal | undefined): Promise<work_result> {
  if (signal === undefined) {
    return work;
  }
  return new Promise<work_result>((resolve, reject) => {
    const reject_with_reason = (): void => {
      reject(signal.reason as Error);
    };
    signal.addEventListener(ABORT_EVENT_NAME, reject_with_reason, { once: true });
    if (signal.aborted) {
      reject_with_reason();
    }
    void work.then(resolve, reject).finally(() => {
      signal.removeEventListener(ABORT_EVENT_NAME, reject_with_reason);
    });
  });
}
