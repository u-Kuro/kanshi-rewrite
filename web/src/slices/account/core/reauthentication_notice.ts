import {
  NOTICE_SEVERITY_WARNING,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  resolve_label,
  type anilist_request_pipeline,
  type notice_dispatcher,
} from '../../../kernel';
import { REAUTHENTICATION_CAUSE } from './account_constants';
import { create_reauthentication_state, type reauthentication_state } from './reauthentication_state';

/**
 * A re-authentication state that shows its one notice through the shared dispatcher. A sign-in or sign out dismisses
 * the cause, so a later expiry can be told again.
 */
export function create_noticed_reauthentication_state(notices: notice_dispatcher): reauthentication_state {
  const reauthentication = create_reauthentication_state(() => {
    const message = resolve_label('reauthentication_notice');
    notices.begin_run().dispatch_notice({ cause: REAUTHENTICATION_CAUSE, message, severity: NOTICE_SEVERITY_WARNING });
  });
  return {
    ...reauthentication,
    clear_reauthentication: () => {
      reauthentication.clear_reauthentication();
      notices.dismiss_cause(REAUTHENTICATION_CAUSE);
    },
  };
}

/** The same pipeline, raising re-authentication whenever AniList refuses a request that carried the token. */
export function watch_refused_tokens(
  pipeline: anilist_request_pipeline,
  reauthentication: Pick<reauthentication_state, 'require_reauthentication'>,
): anilist_request_pipeline {
  return {
    ...pipeline,
    send_request: async (request) => {
      const outcome = await pipeline.send_request(request);
      if (request.access_token !== null && outcome.outcome_kind === RESPONSE_CLASS_AUTHENTICATION_FAILED) {
        reauthentication.require_reauthentication();
      }
      return outcome;
    },
  };
}
