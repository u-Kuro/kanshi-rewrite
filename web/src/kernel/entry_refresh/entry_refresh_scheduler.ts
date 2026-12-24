import {
  REFRESH_BATCH_IDS_MAX,
  REFRESH_FAILURE_COOL_OFF_MILLISECONDS,
  REFRESH_OPENED_AGE_MILLISECONDS,
  REFRESH_OPENED_WINDOW_MILLISECONDS,
  REFRESH_PRIORITY,
  REFRESH_VISIBLE_AGE_MILLISECONDS,
  REFRESH_VISIBLE_DWELL_MILLISECONDS,
} from './entry_refresh_constants';

export type refresh_priority = (typeof REFRESH_PRIORITY)[keyof typeof REFRESH_PRIORITY];

export interface entry_refresh_options {
  /** Fetches and stores these entries. Rejects when nothing was stored. */
  readonly refresh_entries: (media_ids: readonly number[]) => Promise<void>;
  /** The only trace of a failed refresh: the cached data stays and the user sees nothing. */
  readonly log_failure: (failure: unknown) => void;
}

export interface entry_refresh_scheduler {
  readonly request_refresh: (media_id: number, priority: refresh_priority) => void;
  /** A card left the view before it was asked for. An opened entry stays queued. */
  readonly withdraw_visible: (media_id: number) => void;
  readonly report_scroll_movement: () => void;
  readonly stop: () => void;
}

type pending_timer = ReturnType<typeof setTimeout> | undefined;

const FRESH_AGE_BY_PRIORITY: Readonly<Record<refresh_priority, number>> = {
  [REFRESH_PRIORITY.opened]: REFRESH_OPENED_AGE_MILLISECONDS,
  [REFRESH_PRIORITY.visible]: REFRESH_VISIBLE_AGE_MILLISECONDS,
};

function is_within(since_ms: number | undefined, span_ms: number): boolean {
  return since_ms !== undefined && Date.now() - since_ms < span_ms;
}

/** Collects the entries that were opened or are in view and asks for them in batches, one request at a time. */
export function create_entry_refresh_scheduler(options: entry_refresh_options): entry_refresh_scheduler {
  const queued_priorities = new Map<number, refresh_priority>();
  const refreshed_at_ms = new Map<number, number>();
  const failed_at_ms = new Map<number, number>();
  let opened_timer: pending_timer;
  let dwell_timer: pending_timer;
  let requested_ids: ReadonlySet<number> = new Set();
  let is_flush_due = false;

  const has_opened_waiting = (): boolean => [...queued_priorities.values()].includes(REFRESH_PRIORITY.opened);

  /** Opened entries first, then the ones in view, up to the cap. */
  function take_batch(): number[] {
    const ordered_ids = [...queued_priorities]
      .toSorted(([, first_priority], [, second_priority]) => FRESH_AGE_BY_PRIORITY[first_priority] - FRESH_AGE_BY_PRIORITY[second_priority])
      .slice(0, REFRESH_BATCH_IDS_MAX)
      .map(([media_id]) => media_id);
    ordered_ids.forEach((media_id) => queued_priorities.delete(media_id));
    return ordered_ids;
  }

  function flush_when_free(): void {
    if (!is_flush_due || requested_ids.size > 0) {
      return;
    }
    const media_ids = take_batch();
    is_flush_due = queued_priorities.size > 0;
    if (media_ids.length > 0) {
      void send(media_ids);
    }
  }

  function flush_now(): void {
    is_flush_due = true;
    flush_when_free();
  }

  async function send(media_ids: readonly number[]): Promise<void> {
    requested_ids = new Set(media_ids);
    let stamps = refreshed_at_ms;
    try {
      await options.refresh_entries(media_ids);
    } catch (failure) {
      stamps = failed_at_ms;
      options.log_failure(failure);
    }
    media_ids.forEach((media_id) => stamps.set(media_id, Date.now()));
    requested_ids = new Set();
    flush_when_free();
  }

  function start_dwell(): void {
    dwell_timer ??= setTimeout(() => {
      dwell_timer = undefined;
      flush_now();
    }, REFRESH_VISIBLE_DWELL_MILLISECONDS);
  }

  function start_opened_window(): void {
    opened_timer ??= setTimeout(() => {
      opened_timer = undefined;
      flush_now();
    }, REFRESH_OPENED_WINDOW_MILLISECONDS);
  }

  function clear_dwell(): void {
    clearTimeout(dwell_timer);
    dwell_timer = undefined;
  }

  return {
    request_refresh: (media_id, priority) => {
      const is_fresh = is_within(refreshed_at_ms.get(media_id), FRESH_AGE_BY_PRIORITY[priority]);
      if (is_fresh || requested_ids.has(media_id) || is_within(failed_at_ms.get(media_id), REFRESH_FAILURE_COOL_OFF_MILLISECONDS)) {
        return;
      }
      const is_opened = priority === REFRESH_PRIORITY.opened;
      if (is_opened || !queued_priorities.has(media_id)) {
        queued_priorities.set(media_id, priority);
      }
      if (is_opened) {
        start_opened_window();
      } else {
        start_dwell();
      }
    },
    withdraw_visible: (media_id) => {
      if (queued_priorities.get(media_id) === REFRESH_PRIORITY.visible) {
        queued_priorities.delete(media_id);
      }
    },
    report_scroll_movement: () => {
      if (has_opened_waiting()) {
        return;
      }
      is_flush_due = false;
      clear_dwell();
      if (queued_priorities.size > 0) {
        start_dwell();
      }
    },
    stop: () => {
      queued_priorities.clear();
      clear_dwell();
      clearTimeout(opened_timer);
    },
  };
}
