import { answered_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { open_test_database } from '../../../kernel/storage/storage_test_support';
import { RAW_VIEWER_FIELD } from '../core/viewer_query_constants';
import { create_account_stores, mark_sign_in_pending } from './account_store';

export const SIGN_IN_STARTED_AT = 1;
export const SIGNED_IN_USER_NAME = 'signed_in_person';
export const VIEWER_ANSWER = answered_of({
  [RAW_VIEWER_FIELD.viewer]: { [RAW_VIEWER_FIELD.user_id]: 1, [RAW_VIEWER_FIELD.user_name]: SIGNED_IN_USER_NAME },
});

export function open_account_database(): Promise<IDBDatabase> {
  return open_test_database(create_account_stores);
}

/** An account database that waits for a sign-in to return. */
export async function open_waiting_database(): Promise<IDBDatabase> {
  const database = await open_account_database();
  await mark_sign_in_pending(database, SIGN_IN_STARTED_AT);
  return database;
}
