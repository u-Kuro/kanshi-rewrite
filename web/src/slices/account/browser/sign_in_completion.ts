import { RESPONSE_CLASS_DATA, type anilist_request_pipeline } from '../../../kernel';
import { is_sign_in_pending, read_redirect_token } from '../core/access_token';
import { SIGN_IN_OUTCOME } from '../core/account_constants';
import { ACCOUNT_RECORD_KEY } from '../core/account_storage_constants';
import { read_viewer_answer } from '../core/viewer_answer';
import { VIEWER_QUERY } from '../core/viewer_query';
import { VIEWER_REQUEST_KIND } from '../core/viewer_query_constants';
import { read_pending_sign_in_start, store_session_if_pending } from './account_store';

export type sign_in_outcome = (typeof SIGN_IN_OUTCOME)[keyof typeof SIGN_IN_OUTCOME];

export interface sign_in_completion_options {
  readonly database: IDBDatabase;
  readonly pipeline: anilist_request_pipeline;
  /** The fragment of the redirect address. The caller clears it from the address bar at once. */
  readonly page_fragment: string;
  readonly now_milliseconds: number;
}

/**
 * Accepts the token of a redirect only while this app waits for one, and only after AniList answers a Viewer request
 * made with it. Any other outcome stores nothing.
 */
export async function complete_sign_in(options: sign_in_completion_options): Promise<sign_in_outcome> {
  const redirect_token = read_redirect_token(options.page_fragment);
  const started_at_milliseconds = await read_pending_sign_in_start(options.database);
  if (redirect_token === undefined || !is_sign_in_pending(started_at_milliseconds, options.now_milliseconds)) {
    return SIGN_IN_OUTCOME.ignored;
  }
  const viewer_outcome = await options.pipeline.send_request({
    query_variables: {},
    request_kind: VIEWER_REQUEST_KIND,
    variant_ladder: VIEWER_QUERY.variant_ladder,
    access_token: redirect_token.access_token,
    manifest_endpoint_url: null,
  });
  const viewer = viewer_outcome.outcome_kind === RESPONSE_CLASS_DATA ? read_viewer_answer(viewer_outcome.answered_data) : undefined;
  if (viewer === undefined) {
    return SIGN_IN_OUTCOME.failed;
  }
  const session_record = { record_key: ACCOUNT_RECORD_KEY.session, ...redirect_token, ...viewer };
  const is_stored = await store_session_if_pending(options.database, session_record);
  return is_stored ? SIGN_IN_OUTCOME.signed_in : SIGN_IN_OUTCOME.ignored;
}
