import { LOG_LEVEL_WARNING, resolve_label, type log_function, type notice_dispatcher } from '../kernel';
import { is_live_session, read_account_session } from '../slices/account';
import type { account_control_props } from '../slices/account/ui';
import {
  create_edit_confirmation,
  save_confirmed_edit,
  SAVE_LIST_ENTRY_OUTCOME,
  type list_edit_difference,
  type list_entry_change,
  type save_list_entry_result,
} from '../slices/list_editing';
import { MAXIMUM_ENTRIES_PER_CHUNK, put_user_list_entry, refresh_user_list } from '../slices/user_list';
import { LIST_EDIT_FIELD_LABELS, LIST_EDIT_FIELD_SEPARATOR, LIST_EDIT_LOG_CODE } from './home_constants';

export interface list_saving_inputs {
  readonly database: IDBDatabase;
  readonly account: Pick<account_control_props, 'pipeline' | 'reauthentication' | 'now_milliseconds'>;
  readonly notices: notice_dispatcher;
  readonly write_log: log_function;
}

/** What the screen that saves knows: the shown title of an entry, and how to read its list again. */
export interface list_save_context {
  readonly find_title: (media_id: number) => string | undefined;
  readonly on_list_change: () => void;
}

export type save_list_change = (change: list_entry_change, context: list_save_context) => Promise<save_list_entry_result>;

interface started_save {
  readonly context: list_save_context;
  readonly user_name: string;
  readonly access_token: string;
}

/** Saves one change with the signed-in token. One confirmation serves every screen, so edits close together are checked once. */
export function create_list_saving(inputs: list_saving_inputs): save_list_change {
  let latest_save: started_save | undefined;

  function read_latest_save(): started_save {
    if (latest_save === undefined) {
      throw new Error('A list was about to be checked before any change was saved');
    }
    return latest_save;
  }

  function write_warning(message: string): void {
    inputs.write_log(LOG_LEVEL_WARNING, LIST_EDIT_LOG_CODE, message);
  }

  function describe_difference(difference: list_edit_difference): string {
    const field_names = difference.field_names.map((field_name) => resolve_label(LIST_EDIT_FIELD_LABELS[field_name]));
    return `${read_latest_save().context.find_title(difference.media_id) ?? String(difference.media_id)} (${field_names.join(LIST_EDIT_FIELD_SEPARATOR)})`;
  }

  const confirmation = create_edit_confirmation({
    store_entry: (saved_entry) => put_user_list_entry(inputs.database, saved_entry, read_latest_save().user_name),
    refetch_list: async () => {
      const { user_name, access_token, context } = read_latest_save();
      const refetched_list = await refresh_user_list(inputs.database, {
        pipeline: inputs.account.pipeline,
        user_name,
        access_token,
        log_error_messages: (error_messages) => {
          write_warning(error_messages.join(' '));
        },
        entries_per_chunk: MAXIMUM_ENTRIES_PER_CHUNK,
      });
      context.on_list_change();
      return refetched_list;
    },
    begin_notice_run: () => inputs.notices.begin_run(),
    message_of: (differences) => `${resolve_label('save_not_kept')}: ${differences.map(describe_difference).join('; ')}`,
    report_refetch_rejection: (rejection) => {
      write_warning(String(rejection));
    },
  });

  return async (change, context) => {
    const session = await read_account_session(inputs.database);
    let save_result: save_list_entry_result = { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.sign_in_required };
    if (is_live_session(session, inputs.account.now_milliseconds())) {
      latest_save = { context, user_name: session.user_name, access_token: session.access_token };
      save_result = await save_confirmed_edit({ pipeline: inputs.account.pipeline, access_token: session.access_token, change }, confirmation);
    }
    // Someone who was signed in is asked to sign in again; someone who never was only sees the drawer message.
    if (session !== null && save_result.outcome_kind === SAVE_LIST_ENTRY_OUTCOME.sign_in_required) {
      inputs.account.reauthentication.require_reauthentication();
    }
    if (save_result.outcome_kind === SAVE_LIST_ENTRY_OUTCOME.saved) {
      context.on_list_change();
    }
    return save_result;
  };
}
