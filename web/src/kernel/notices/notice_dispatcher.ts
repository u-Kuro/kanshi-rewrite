import * as valibot from 'valibot';
import {
  NOTICE_OUTCOME_CAUSE_ALREADY_NOTICED_IN_RUN,
  NOTICE_OUTCOME_DUPLICATE,
  NOTICE_OUTCOME_PRESENTED,
  NOTICE_OUTCOME_SILENCED,
} from './notice_constants';
import { notice_schema } from './notice_contract';
import type { notice, notice_outcome } from './notice_contract';

export interface notice_dispatcher_dependencies {
  /** The only place a notice becomes visible; the app shell installs the real one. */
  readonly present_notice: (notice: notice) => void;
  /** False while the user does not use the feature behind the cause: such a notice stays silent. */
  readonly is_cause_relevant_to_user: (cause: string) => boolean;
}

/** The notices of one run of work (one refresh, one sync, one recommendation pass). */
export interface notice_run {
  readonly dispatch_notice: (notice: notice) => notice_outcome;
}

export interface notice_dispatcher {
  readonly begin_run: () => notice_run;
  /** Call when the user dismisses the notice or the cause is resolved, so the same message may appear again later. */
  readonly dismiss_cause: (cause: string) => void;
}

/**
 * One dispatcher for every notice. A notice is dropped when the user does not use the feature, when the run already
 * showed one notice for the cause, or when the very same message is still active for the cause.
 */
export function create_notice_dispatcher(dependencies: notice_dispatcher_dependencies): notice_dispatcher {
  const active_message_by_cause = new Map<string, string>();

  function dismiss_cause(cause: string): void {
    active_message_by_cause.delete(cause);
  }

  function begin_run(): notice_run {
    const causes_presented_in_this_run = new Set<string>();

    function dispatch_notice(notice: notice): notice_outcome {
      const checked_notice = valibot.parse(notice_schema, notice);
      if (!dependencies.is_cause_relevant_to_user(checked_notice.cause)) {
        return NOTICE_OUTCOME_SILENCED;
      }
      if (causes_presented_in_this_run.has(checked_notice.cause)) {
        return NOTICE_OUTCOME_CAUSE_ALREADY_NOTICED_IN_RUN;
      }
      if (active_message_by_cause.get(checked_notice.cause) === checked_notice.message) {
        return NOTICE_OUTCOME_DUPLICATE;
      }
      causes_presented_in_this_run.add(checked_notice.cause);
      active_message_by_cause.set(checked_notice.cause, checked_notice.message);
      dependencies.present_notice(checked_notice);
      return NOTICE_OUTCOME_PRESENTED;
    }

    return { dispatch_notice };
  }

  return { begin_run, dismiss_cause };
}
