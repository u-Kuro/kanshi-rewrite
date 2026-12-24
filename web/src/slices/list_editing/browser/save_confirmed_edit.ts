import { save_list_entry, type save_list_entry_options, type save_list_entry_result } from '../core/save_list_entry';
import { SAVE_LIST_ENTRY_OUTCOME } from '../core/save_list_entry_constants';
import type { edit_confirmation } from './edit_confirmation';

/** A saved answer goes to the confirmation, which stores it and later checks it against the refetched list. */
export async function save_confirmed_edit(options: save_list_entry_options, confirmation: edit_confirmation): Promise<save_list_entry_result> {
  const save_result = await save_list_entry(options);
  if (save_result.outcome_kind === SAVE_LIST_ENTRY_OUTCOME.saved) {
    await confirmation.confirm_edit(options.change, save_result.entry_record);
  }
  return save_result;
}
