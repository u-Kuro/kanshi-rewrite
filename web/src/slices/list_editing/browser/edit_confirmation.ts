import { NOTICE_SEVERITY_WARNING, type notice_run } from '../../../kernel';
import { USER_LIST_FETCH_KIND, type completed_user_list_fetch, type failed_user_list_fetch, type user_list_entry_record } from '../../user_list';
import { carry_over_edits, differences_of, merged_edit, type confirmed_edit, type list_edit_difference } from '../core/edit_comparison';
import { EDIT_REFRESH_DEBOUNCE_MS, LIST_EDIT_MISMATCH_CAUSE } from '../core/edit_confirmation_constants';
import type { list_entry_change } from '../core/save_list_entry';

/** What this needs of a user list refresh; the result of refresh_user_list fits it. */
export type refetched_user_list = Pick<completed_user_list_fetch, 'entries' | 'fetch_kind'> | Pick<failed_user_list_fetch, 'fetch_kind'>;

export interface edit_confirmation_dependencies {
  readonly store_entry: (saved_entry: user_list_entry_record) => Promise<unknown>;
  readonly refetch_list: () => Promise<refetched_user_list>;
  readonly begin_notice_run: () => notice_run;
  /** Words the one notice: which entries and which edited fields did not stick. */
  readonly message_of: (differences: readonly list_edit_difference[]) => string;
  readonly report_refetch_rejection: (rejection: unknown) => void;
}

export interface edit_confirmation {
  /** Call with a saved mutation answer. Resolves once the answer is stored; the comparison follows after the window. */
  readonly confirm_edit: (change: list_entry_change, saved_entry: user_list_entry_record) => Promise<void>;
}

export function create_edit_confirmation(dependencies: edit_confirmation_dependencies): edit_confirmation {
  let unchecked_edits = new Map<number, confirmed_edit>();
  let window_timer: ReturnType<typeof setTimeout> | undefined;
  let last_check = Promise.resolve();

  async function check_edits(): Promise<void> {
    const checked_edits = unchecked_edits;
    unchecked_edits = new Map();
    const refetched = await dependencies.refetch_list();
    // An edit made while the list was on its way is newer than the list, so its answer goes back over it.
    await Promise.all([...unchecked_edits.values()].map((newer_edit) => dependencies.store_entry(newer_edit.saved_entry)));
    const settled_edits = carry_over_edits(checked_edits, unchecked_edits);
    // A failed refetch raises nothing: the edit stands and the next normal refresh repairs the list.
    if (refetched.fetch_kind === USER_LIST_FETCH_KIND.failed) {
      return;
    }
    const differences = differences_of(settled_edits, refetched.entries);
    if (differences.length > 0) {
      const message = dependencies.message_of(differences);
      dependencies.begin_notice_run().dispatch_notice({ cause: LIST_EDIT_MISMATCH_CAUSE, message, severity: NOTICE_SEVERITY_WARNING });
    }
  }

  function restart_window(): void {
    clearTimeout(window_timer);
    window_timer = setTimeout(() => {
      // Checks run one after another, so an older list never lands on top of a newer one.
      last_check = last_check.then(check_edits).catch(dependencies.report_refetch_rejection);
    }, EDIT_REFRESH_DEBOUNCE_MS);
  }

  async function confirm_edit(change: list_entry_change, saved_entry: user_list_entry_record): Promise<void> {
    unchecked_edits.set(change.media_id, merged_edit(unchecked_edits.get(change.media_id), change, saved_entry));
    restart_window();
    await dependencies.store_entry(saved_entry);
  }

  return { confirm_edit };
}
