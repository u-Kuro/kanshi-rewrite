import { LOG_LEVELS } from './log_constants';

export type log_level = (typeof LOG_LEVELS)[number];

/** What a sink receives for every call to the log function. */
export interface log_entry {
  readonly level: log_level;
  readonly code: string;
  readonly message: string;
}

export type log_sink = (entry: log_entry) => void;
export type log_function = (level: log_level, code: string, message: string) => void;

export interface log_channel {
  readonly write_log: log_function;
  /** The diagnostics slice installs its sink here; null removes the installed sink. */
  readonly install_sink: (sink: log_sink | null) => void;
}

/**
 * One channel for the whole app. Code logs through write_log and never learns where entries go. With no sink
 * installed a call does nothing, and a sink that throws never breaks the code that logged.
 */
export function create_log_channel(): log_channel {
  let installed_sink: log_sink | null = null;

  function install_sink(sink: log_sink | null): void {
    installed_sink = sink;
  }

  function write_log(level: log_level, code: string, message: string): void {
    const sink_to_call = installed_sink;
    if (sink_to_call === null) {
      return;
    }
    try {
      sink_to_call({ level, code, message });
    } catch {
      // A broken sink must never break the code that logged, and there is no safer place to report it.
    }
  }

  return { write_log, install_sink };
}
