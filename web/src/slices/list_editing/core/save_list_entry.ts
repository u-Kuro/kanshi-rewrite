import * as valibot from 'valibot';
import {
  read_query_document,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_DATA,
  OUTCOME_ALL_VARIANTS_REJECTED,
  type anilist_request_pipeline,
  type query_document,
} from '../../../kernel';
import { read_user_list_entry_record, type user_list_entry_record } from '../../user_list';
import save_list_entry_document_text from '../../../../../contracts/anilist/save_list_entry.graphql?raw';
import {
  SAVE_LIST_ENTRY_OUTCOME,
  SAVE_LIST_ENTRY_REQUEST_KIND,
  SAVE_LIST_ENTRY_VARIABLE,
  SAVE_LIST_ENTRY_VARIANT_LABELS,
  SAVED_LIST_ENTRY_ANSWER_FIELD,
} from './save_list_entry_constants';

export const SAVE_LIST_ENTRY_MUTATION: query_document = read_query_document(save_list_entry_document_text, SAVE_LIST_ENTRY_VARIANT_LABELS);

/** Only the fields present here are sent, so AniList keeps the others as they are. */
export interface list_entry_change {
  readonly media_id: user_list_entry_record['media_id'];
  readonly list_status?: user_list_entry_record['list_status'];
  /** On the 100 point scale, whatever scoring method the user chose. */
  readonly score?: user_list_entry_record['score'];
  /** Episodes or chapters. */
  readonly progress?: user_list_entry_record['progress'];
  readonly progress_volumes?: number;
}

export interface save_list_entry_options {
  readonly pipeline: anilist_request_pipeline;
  readonly access_token: string;
  readonly change: list_entry_change;
}

export type save_list_entry_result =
  | { readonly outcome_kind: typeof SAVE_LIST_ENTRY_OUTCOME.saved; readonly entry_record: user_list_entry_record }
  | { readonly outcome_kind: typeof SAVE_LIST_ENTRY_OUTCOME.rejected; readonly error_messages: readonly string[] }
  | { readonly outcome_kind: typeof SAVE_LIST_ENTRY_OUTCOME.sign_in_required | typeof SAVE_LIST_ENTRY_OUTCOME.not_saved };

const saved_answer_schema = valibot.object({ [SAVED_LIST_ENTRY_ANSWER_FIELD]: valibot.unknown() });

function read_saved_entry(answered_data: unknown): save_list_entry_result {
  const answer = valibot.safeParse(saved_answer_schema, answered_data);
  const entry_record = answer.success ? read_user_list_entry_record(answer.output[SAVED_LIST_ENTRY_ANSWER_FIELD]) : null;
  return entry_record === null
    ? { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.not_saved }
    : { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.saved, entry_record };
}

function build_save_variables(change: list_entry_change): Record<string, unknown> {
  return {
    [SAVE_LIST_ENTRY_VARIABLE.media_id]: change.media_id,
    [SAVE_LIST_ENTRY_VARIABLE.list_status]: change.list_status,
    [SAVE_LIST_ENTRY_VARIABLE.score]: change.score,
    [SAVE_LIST_ENTRY_VARIABLE.progress]: change.progress,
    [SAVE_LIST_ENTRY_VARIABLE.progress_volumes]: change.progress_volumes,
  };
}

/** Sends one edit and nothing is written locally here. A field left undefined is not part of the request body. */
export async function save_list_entry(options: save_list_entry_options): Promise<save_list_entry_result> {
  const save_outcome = await options.pipeline.send_request({
    request_kind: SAVE_LIST_ENTRY_REQUEST_KIND,
    variant_ladder: SAVE_LIST_ENTRY_MUTATION.variant_ladder,
    query_variables: build_save_variables(options.change),
    access_token: options.access_token,
    manifest_endpoint_url: null,
  });
  switch (save_outcome.outcome_kind) {
    case RESPONSE_CLASS_DATA:
      return read_saved_entry(save_outcome.answered_data);
    case RESPONSE_CLASS_AUTHENTICATION_FAILED:
      return { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.sign_in_required };
    case OUTCOME_ALL_VARIANTS_REJECTED:
      return { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.rejected, error_messages: save_outcome.error_messages };
    default:
      return { outcome_kind: SAVE_LIST_ENTRY_OUTCOME.not_saved };
  }
}
