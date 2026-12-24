import { LOG_LEVEL_WARNING } from '../kernel';
import type { log_function } from '../kernel';

/** Puts the messages of one source into the log as a single warning. */
export function create_message_log(write_log: log_function, log_code: string) {
  return (messages: readonly string[]): void => {
    write_log(LOG_LEVEL_WARNING, log_code, messages.join(' '));
  };
}
